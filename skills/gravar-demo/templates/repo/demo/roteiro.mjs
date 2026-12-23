#!/usr/bin/env node
// gravar-demo · decide SE o PR ganha demo e QUAIS telas gravar.
// Uso: node demo/roteiro.mjs --pr <n> [--saida demo-saida/roteiro.json]
//      node demo/roteiro.mjs --arquivos a.tsx,b.css --titulo "..."   (teste local, sem GitHub)
// Precisa de GH_TOKEN e GH_REPO para ler o PR. A IA só entra se config.ia.ativo = true e a chave
// existir (ANTHROPIC_API_KEY ou GEMINI_API_KEY); sem isso, ou se a IA falhar, usa as regras do config.
// Não roda código do PR: lê só a lista de arquivos e o diff pela API.
// Instalado pela skill gravar-demo do kit Forja.
import { readFileSync, writeFileSync, mkdirSync, appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));

export function args(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) o[argv[i].slice(2)] = argv[i + 1]?.startsWith("--") ? true : argv[++i] ?? true;
  }
  return o;
}

// glob simples: ** (qualquer pasta), * (qualquer coisa sem /), ? e {a,b}
export function globParaRegex(glob) {
  let r = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      i++;
      if (glob[i + 1] === "/") { i++; r += "(?:.*/)?"; } else r += ".*";
    } else if (c === "*") r += "[^/]*";
    else if (c === "?") r += "[^/]";
    else if (c === "{") { const f = glob.indexOf("}", i); r += "(?:" + glob.slice(i + 1, f).split(",").map(esc).join("|") + ")"; i = f; }
    else r += esc(c);
  }
  return new RegExp("^" + r + "$");
}
const esc = (s) => s.replace(/[.+^$()|[\]\\]/g, "\\$&");
export const casa = (arq, globs = []) => globs.some((g) => globParaRegex(g).test(arq));

// Regras fixas: quais arquivos são de tela e quais telas eles tocam.
export function porRegras(cfg, arquivos, titulo) {
  const deTela = arquivos.filter((a) => casa(a, cfg.arquivos_de_tela) && !casa(a, cfg.ignorar));
  if (!deTela.length) return { mexeEmTela: false, arquivosDeTela: [], telas: [] };
  const max = cfg.max_telas ?? 3;
  let telas = (cfg.telas ?? []).filter((t) => deTela.some((a) => casa(a, t.arquivos)));
  // Tela específica primeiro (a que tem menos globs amplos); a padrão só se nada mais casou.
  const especificas = telas.filter((t) => !t.padrao);
  telas = especificas.length ? especificas : telas;
  if (!telas.length) telas = (cfg.telas ?? []).filter((t) => t.padrao).slice(0, 1);
  if (!telas.length && cfg.telas?.length) telas = [cfg.telas[0]];
  return {
    mexeEmTela: true,
    arquivosDeTela: deTela,
    telas: telas.slice(0, max).map((t) => ({ ...t, legenda: t.legenda || `${t.nome}: ${titulo}` })),
  };
}

async function gh(caminho) {
  const r = await fetch(`https://api.github.com/repos/${process.env.GH_REPO}/${caminho}`, {
    headers: { authorization: `Bearer ${process.env.GH_TOKEN}`, accept: "application/vnd.github+json" },
  });
  if (!r.ok) throw new Error(`GitHub ${r.status} em ${caminho}`);
  return r.json();
}

// IA opcional e barata: escolhe as telas e escreve legendas curtas. Devolve null se não der.
export async function porIa(cfg, pr, arquivos, base) {
  const ia = cfg.ia ?? {};
  if (!ia.ativo) return null;
  const chave = ia.provedor === "gemini" ? process.env.GEMINI_API_KEY : process.env.ANTHROPIC_API_KEY;
  if (!chave) { console.log("IA ligada, mas sem chave no ambiente: usando as regras."); return null; }
  const diff = arquivos.map((f) => `### ${f.filename}\n${(f.patch ?? "").slice(0, 1500)}`).join("\n").slice(0, 12000);
  const telas = (cfg.telas ?? []).map((t) => `- ${t.nome} (${t.rota})${t.descricao ? ": " + t.descricao : ""}`).join("\n");
  const prompt = `Você escolhe quais telas de um app gravar para mostrar a mudança de um pull request.
Responda SÓ com JSON: {"telas":[{"nome":"<nome da lista>","legenda":"<frase curta em português, até 80 caracteres>"}]}
No máximo ${cfg.max_telas ?? 3} telas, em ordem de importância. Use só nomes da lista. Se nenhuma tela mudou de verdade, devolva {"telas":[]}.

Telas do app:
${telas}

PR: ${pr.title}
${(pr.body ?? "").slice(0, 1500)}

Diff (resumido):
${diff}`;
  try {
    let texto;
    if (ia.provedor === "gemini") {
      const m = ia.modelo || "gemini-3.5-flash-lite";
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": chave },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", maxOutputTokens: 400 } }),
      });
      if (!r.ok) throw new Error(`Gemini ${r.status}`);
      texto = (await r.json()).candidates?.[0]?.content?.parts?.[0]?.text;
    } else {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: ia.modelo || "claude-haiku-5-5", max_tokens: 400, messages: [{ role: "user", content: prompt }] }),
      });
      if (!r.ok) throw new Error(`Anthropic ${r.status}`);
      texto = (await r.json()).content?.find((c) => c.type === "text")?.text;
    }
    const json = JSON.parse(texto.slice(texto.indexOf("{"), texto.lastIndexOf("}") + 1));
    const porNome = new Map((cfg.telas ?? []).map((t) => [t.nome, t]));
    const escolhidas = (json.telas ?? [])
      .filter((t) => porNome.has(t.nome))
      .slice(0, cfg.max_telas ?? 3)
      .map((t) => ({ ...porNome.get(t.nome), legenda: String(t.legenda || "").slice(0, 100) || porNome.get(t.nome).nome }));
    return escolhidas.length ? escolhidas : base.telas; // IA não achou nada: fica com as regras
  } catch (e) {
    console.log(`IA falhou (${e.message}): usando as regras.`);
    return null;
  }
}

async function main() {
  const a = args(process.argv.slice(2));
  const cfg = JSON.parse(readFileSync(a.config ?? join(AQUI, "config.json"), "utf8"));
  const saida = a.saida ?? "demo-saida/roteiro.json";
  let pr = { title: a.titulo ?? "", body: "", draft: false }, arquivos;
  if (a.arquivos) arquivos = String(a.arquivos).split(",").map((filename) => ({ filename }));
  else {
    pr = await gh(`pulls/${a.pr}`);
    arquivos = [];
    for (let p = 1; p <= 30; p++) {
      const pag = await gh(`pulls/${a.pr}/files?per_page=100&page=${p}`);
      arquivos.push(...pag);
      if (pag.length < 100) break;
    }
  }
  const nomes = arquivos.filter((f) => f.status !== "removed").map((f) => f.filename);
  let r = porRegras(cfg, nomes, pr.title);
  let motivo = r.mexeEmTela ? "mexe em tela" : "não mexe em tela";
  if (cfg.ativo === false) { r = { ...r, mexeEmTela: false }; motivo = "desligado no demo/config.json"; }
  if (pr.draft && !cfg.rascunho) { r = { ...r, mexeEmTela: false }; motivo = "PR em rascunho"; }
  if (r.mexeEmTela) {
    const ia = await porIa(cfg, pr, arquivos.filter((f) => r.arquivosDeTela.includes(f.filename)), r);
    if (ia) { r.telas = ia; r.roteiroPor = `ia:${cfg.ia.provedor}/${cfg.ia.modelo}`; } else r.roteiroPor = "regras";
  }
  const roteiro = { ...r, motivo, pr: a.pr ? Number(a.pr) : null, titulo: pr.title, tamanho: cfg.tamanho, antes_url: cfg.antes_url || "", local: cfg.local, mascaras: cfg.comparar?.mascaras ?? [] };
  mkdirSync(dirname(saida), { recursive: true });
  writeFileSync(saida, JSON.stringify(roteiro, null, 2));
  console.log(`${motivo}. Telas: ${r.telas.map((t) => t.nome).join(", ") || "nenhuma"}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `gravar=${r.mexeEmTela ? "sim" : "nao"}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
