#!/usr/bin/env node
// orquestra.mjs — descobre quais IAs estão liberadas, escolhe quem faz cada tarefa
// e chama a próxima da fila quando o limite de uma acabar.
// Sem dependências. Node 18+. Funciona no Windows, macOS e Linux.
//
//   node orquestra.mjs detectar [--json]
//   node orquestra.mjs rotear <papel> [--eu <provedor>] [--autor <provedor>] [--json]
//   node orquestra.mjs chamar <papel> --briefing <arquivo> [--saida <arquivo>]
//                             [--eu <provedor>] [--autor <provedor>] [--escrever]
//                             [--so <provedor>] [--modelo <id>] [--timeout-min 30]
//   node orquestra.mjs esgotado <provedor> [--horas 5]
//   node orquestra.mjs liberar <provedor>
//   node orquestra.mjs status
//   node orquestra.mjs papeis
//   node orquestra.mjs custo [--branch <nome>|--todas] [--desde AAAA-MM-DD] [--json|--bloco|--publicar]
//   node orquestra.mjs registrar --provedor <p> --modelo <id> [--entrada N --saida N --cache-leitura N]
//                             [--usd 0.12] [--tarefa <id>] [--papel <papel>]
//
// Códigos de saída de `chamar`: 0 = resultado gravado; 10 = a vez é sua (o orquestrador
// faz a tarefa ele mesmo); 20 = todos os provedores esgotados ou indisponíveis; 1 = erro.

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync, appendFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import * as custo from "./custo.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const CATALOGO_PADRAO = join(AQUI, "..", "config", "modelos.json");
const HOME_ORQ = process.env.ORQUESTRA_HOME || join(homedir(), ".orquestra");
const ESTADO = join(HOME_ORQ, "estado.json");
const DETECTADO = join(HOME_ORQ, "detectado.json");
const WIN = process.platform === "win32";
const PROVEDORES = ["anthropic", "openai", "google"];
const APELIDOS = { claude: "anthropic", anthropic: "anthropic", codex: "openai", gpt: "openai", openai: "openai",
  chatgpt: "openai", gemini: "google", google: "google", agy: "google", antigravity: "google" };

// ---------- utilidades ----------
function args(argv) {
  const pos = [], op = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const v = argv[i + 1];
      if (v === undefined || v.startsWith("--")) op[k] = true; else { op[k] = v; i++; }
    } else pos.push(a);
  }
  return { pos, op };
}
const lerJson = (p, padrao) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return padrao; } };
const gravarJson = (p, d) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, JSON.stringify(d, null, 2)); };
const prov = (x) => { if (!x) return null; const p = APELIDOS[String(x).toLowerCase()]; if (!p) throw new Error(`provedor desconhecido: ${x} (use anthropic|openai|google)`); return p; };
const catalogo = () => lerJson(process.env.ORQUESTRA_CATALOGO || CATALOGO_PADRAO, null) ?? (() => { throw new Error("config/modelos.json não encontrado"); })();

function quote(a) {
  if (!WIN) return a;
  if (/^[\w\-.:\\/=@]+$/.test(a)) return a;
  return `"${String(a).replace(/"/g, '\\"')}"`;
}
function rodar(cmd, argv, { timeoutMs = 60_000, input } = {}) {
  const r = spawnSync(WIN ? cmd : cmd, WIN ? argv.map(quote) : argv, {
    encoding: "utf8", timeout: timeoutMs, input, shell: WIN, maxBuffer: 64 * 1024 * 1024,
    env: process.env,
  });
  return { code: r.status ?? (r.error ? 127 : 1), out: r.stdout ?? "", err: (r.stderr ?? "") + (r.error ? String(r.error.message) : ""), timedOut: r.error?.code === "ETIMEDOUT" };
}
function existe(cmd) {
  const r = spawnSync(WIN ? "where" : "which", [cmd], { encoding: "utf8", shell: WIN });
  return r.status === 0 && (r.stdout || "").trim().length > 0;
}

// ---------- estado (limites esgotados) ----------
function estado() { return lerJson(ESTADO, { esgotado: {} }); }
function marcarEsgotado(p, horas, motivo) {
  const e = estado();
  const ate = new Date(Date.now() + horas * 3600_000).toISOString();
  e.esgotado[p] = { ate, motivo: String(motivo || "").slice(0, 300), marcado_em: new Date().toISOString() };
  gravarJson(ESTADO, e);
  return ate;
}
function liberar(p) { const e = estado(); delete e.esgotado[p]; gravarJson(ESTADO, e); }
function esgotadoAte(p) {
  const x = estado().esgotado[p];
  if (!x) return null;
  if (new Date(x.ate) <= new Date()) { liberar(p); return null; }
  return x.ate;
}

// ---------- detecção ----------
function versao(cmd) {
  const r = rodar(cmd, ["--version"], { timeoutMs: 20_000 });
  return r.code === 0 ? (r.out || r.err).trim().split("\n")[0] : null;
}
function modelosDoAgy(cli) {
  const r = rodar(cli, ["models"], { timeoutMs: 30_000 });
  if (r.code !== 0) return null;
  return [...new Set((r.out.match(/[a-z0-9][a-z0-9.\-]+/gi) || []).filter((s) => /gemini|claude|gpt/i.test(s)).map((s) => s.toLowerCase()))];
}
function logado(p, cli) {
  // Melhor esforço: cada CLI tem um jeito; quando não dá para saber, devolve null.
  if (p === "openai") { const r = rodar(cli, ["login", "status"], { timeoutMs: 20_000 }); return r.code === 0 ? !/not logged/i.test(r.out + r.err) : null; }
  if (p === "google" && cli === "agy") { const r = rodar(cli, ["login", "--status"], { timeoutMs: 20_000 }); return r.code === 0 ? !/not (signed|logged)/i.test(r.out + r.err) : false; }
  return null;
}

function detectar() {
  const cat = catalogo();
  const res = { em: new Date().toISOString(), sistema: process.platform, provedores: {} };
  for (const p of PROVEDORES) {
    const c = cat.provedores[p];
    let cli = null;
    if (existe(c.cli)) cli = c.cli;
    else if (c.cli_alternativo && existe(c.cli_alternativo)) cli = c.cli_alternativo;
    const temChave = !!process.env[c.chave_api];
    const info = { nome: c.nome, cli, versao: cli ? versao(cli) : null, logado: null, chave_api: temChave ? c.chave_api : null,
      modelos_da_conta: null, niveis: {}, esgotado_ate: esgotadoAte(p) };
    if (cli) info.logado = logado(p, cli);
    if (p === "google" && cli === "agy") info.modelos_da_conta = modelosDoAgy(cli);
    // agy usa slugs próprios (com esforço no nome); API e Gemini CLI antigo usam os ids da API.
    const tabela = cli === "agy" || !c.niveis_api ? c.niveis : c.niveis_api;
    for (const [nivel, candidatos] of Object.entries(tabela)) {
      const lista = info.modelos_da_conta;
      info.niveis[nivel] = lista ? (candidatos.find((m) => lista.some((x) => x === m || x.startsWith(m))) ?? null) : candidatos[0];
    }
    info.modo = cli && info.logado !== false ? "cli" : temChave ? "api" : null;
    info.disponivel = !!info.modo;
    res.provedores[p] = info;
  }
  gravarJson(DETECTADO, res);
  return res;
}
function detectado(maxIdadeMin = 720) {
  const d = lerJson(DETECTADO, null);
  if (d && Date.now() - new Date(d.em).getTime() < maxIdadeMin * 60_000) {
    for (const p of PROVEDORES) if (d.provedores[p]) d.provedores[p].esgotado_ate = esgotadoAte(p);
    return d;
  }
  return detectar();
}

// ---------- roteamento ----------
function rotear(papel, { eu, autor, so, modelo } = {}) {
  const cat = catalogo();
  const r = cat.papeis[papel];
  if (!r) throw new Error(`papel desconhecido: ${papel}. Rode \`papeis\` para ver a lista.`);
  const det = detectado();
  let ordem = so ? [so] : [...r.ordem];
  const pulados = [];
  if (r.regra_especial === "outro_provedor" && autor) {
    ordem = ordem.filter((p) => p !== autor);
    pulados.push({ provedor: autor, motivo: "foi o autor; revisão vai para outro provedor" });
  }
  const rota = [];
  for (const p of ordem) {
    const d = det.provedores[p];
    const m = modelo || r.modelo_preferido?.[p] || d?.niveis?.[r.nivel];
    if (d?.esgotado_ate) { pulados.push({ provedor: p, motivo: `limite esgotado até ${d.esgotado_ate}` }); continue; }
    if (p === eu) { rota.push({ provedor: p, modelo: m, modo: "eu" }); continue; }
    if (!d?.disponivel) { pulados.push({ provedor: p, motivo: "sem CLI logada nem chave de API" }); continue; }
    if (!m) { pulados.push({ provedor: p, motivo: `nenhum modelo do nível ${r.nivel} na sua conta` }); continue; }
    rota.push({ provedor: p, modelo: m, modo: d.modo });
  }
  return { papel, nivel: r.nivel, por_que: r.por_que, rota, pulados };
}

// ---------- chamadas ----------
function promptPara(briefingAbs, escrever) {
  return [
    `Você é um executor chamado por um orquestrador. Leia o briefing em ${briefingAbs} e faça exatamente o que ele pede.`,
    escrever ? "Você pode editar arquivos do repositório, só os que o briefing permite." : "Não edite nenhum arquivo: só leia e responda.",
    "Termine com a seção '## Resultado' seguida da seção '## Pendências' (ou 'nenhuma').",
  ].join(" ");
}
function argsCli(p, cli, modelo, prompt, escrever, saidaTmp) {
  if (p === "anthropic") return ["-p", prompt, "--model", modelo, "--output-format", "json",
    "--permission-mode", escrever ? "acceptEdits" : "default"];
  if (p === "openai") return ["exec", "-m", modelo, "--sandbox", escrever ? "workspace-write" : "read-only", "--json", "-o", saidaTmp, prompt];
  if (cli === "agy") return ["-p", prompt, "--model", modelo, "--output-format", "json"];
  return ["-p", prompt, "-m", modelo, "--output-format", "json", "--approval-mode", escrever ? "auto_edit" : "default"]; // gemini cli
}
// Devolve o texto da resposta e, quando a CLI informa, os tokens gastos (e o custo, no caso do claude).
function extrair(p, cli, r, saidaTmp) {
  const json = () => { try { return JSON.parse(r.out); } catch { return null; } };
  if (p === "anthropic") {
    const j = json();
    if (!j) return { texto: r.out };
    return { texto: j.result ?? "", ...custo.usoClaudeCli(j), erro: j.is_error ? String(j.result ?? "erro") : null };
  }
  if (p === "openai") {
    const uso = custo.usoCodexJsonl(r.out);
    const t = existsSync(saidaTmp) ? readFileSync(saidaTmp, "utf8") : "";
    return { texto: t.trim() ? t : r.out, uso };
  }
  const j = json();
  if (!j) return { texto: r.out };
  return { texto: j.response ?? r.out, uso: custo.usoGoogleCli(j) };
}
function bateuLimite(p, r) {
  const c = catalogo().provedores[p];
  if (c.codigo_de_saida_limite !== undefined && r.code === c.codigo_de_saida_limite) return true;
  if (r.code === 0) return false;
  const txt = (r.out + "\n" + r.err).toLowerCase();
  return c.sinais_de_limite.some((s) => txt.includes(s.toLowerCase()));
}
function horasDeEspera(p, r) {
  const txt = r.out + "\n" + r.err;
  const m = txt.match(/(?:try again in|resets? in|tente novamente em)\s*(\d+(?:\.\d+)?)\s*(min|minute|minutes|h|hour|hours|hora|horas)/i);
  if (m) { const n = parseFloat(m[1]); return /^h/i.test(m[2]) ? n : Math.max(n / 60, 0.1); }
  return catalogo().provedores[p].espera_padrao_horas;
}
async function chamarApi(p, modelo, texto) {
  const k = process.env[catalogo().provedores[p].chave_api];
  let url, init, pega;
  if (p === "anthropic") {
    url = "https://api.anthropic.com/v1/messages";
    init = { headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: modelo, max_tokens: 32000, messages: [{ role: "user", content: texto }] }) };
    pega = (j) => j.content?.filter((b) => b.type === "text").map((b) => b.text).join("\n");
  } else if (p === "openai") {
    url = "https://api.openai.com/v1/responses";
    init = { headers: { authorization: `Bearer ${k}`, "content-type": "application/json" }, body: JSON.stringify({ model: modelo, input: texto }) };
    pega = (j) => j.output_text ?? j.output?.flatMap((o) => o.content ?? []).filter((c) => c.type === "output_text").map((c) => c.text).join("\n");
  } else {
    url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent`;
    init = { headers: { "x-goog-api-key": k, "content-type": "application/json" }, body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: texto }] }] }) };
    pega = (j) => j.candidates?.[0]?.content?.parts?.map((x) => x.text).join("") ;
  }
  const resp = await fetch(url, { method: "POST", ...init });
  const corpo = await resp.text();
  if (!resp.ok) return { code: resp.status === 429 ? 429 : 1, out: "", err: `HTTP ${resp.status} ${corpo.slice(0, 500)}` };
  try { const j = JSON.parse(corpo); return { code: 0, out: pega(j) ?? "", err: "", uso: custo.usoApi(p, j) }; } catch (e) { return { code: 1, out: "", err: String(e) }; }
}

// Pasta .orquestra do repo: a do briefing, se ele estiver dentro de uma; senão a raiz do git (ou a pasta atual).
function pastaOrquestra(briefing) {
  const partes = resolve(briefing ?? ".").split(/[\\/]/);
  const i = partes.lastIndexOf(".orquestra");
  if (i >= 0) return partes.slice(0, i + 1).join("/") || "/";
  const g = spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" });
  return join(g.status === 0 ? g.stdout.trim() : process.cwd(), ".orquestra");
}
function branchAtual() {
  const g = spawnSync("git", ["branch", "--show-current"], { encoding: "utf8" });
  return g.status === 0 && g.stdout.trim() ? g.stdout.trim() : null;
}
const arquivoCustos = (briefing) => join(pastaOrquestra(briefing), "custos.jsonl");

function log(saida, evento) {
  try { appendFileSync(join(dirname(saida), "log.jsonl"), JSON.stringify({ em: new Date().toISOString(), ...evento }) + "\n"); } catch {}
}

// Na revisão, guarda os achados ("Achados: alto=N medio=N baixo=N") e quem escreveu o código revisado.
function achadosDaRevisao(papel, r, op) {
  if (papel !== "revisao" || r.code !== 0) return {};
  const achados = custo.lerAchados(r.out);
  return achados ? { achados, ...(prov(op.autor) ? { autor: prov(op.autor) } : {}) } : {};
}

async function chamar(papel, op) {
  if (!op.briefing) throw new Error("faltou --briefing <arquivo>");
  const briefing = resolve(op.briefing);
  if (!existsSync(briefing)) throw new Error(`briefing não existe: ${briefing}`);
  const saida = resolve(op.saida || join(dirname(briefing), `resultado-${papel}.md`));
  const escrever = !!op.escrever;
  const timeoutMs = (parseFloat(op["timeout-min"]) || 30) * 60_000;
  const plano = rotear(papel, { eu: prov(op.eu), autor: prov(op.autor), so: prov(op.so), modelo: op.modelo });
  const det = detectado();
  const tentativas = [];

  for (const passo of plano.rota) {
    if (passo.modo === "eu") {
      const msg = { acao: "faca_voce", papel, provedor: passo.provedor, modelo: passo.modelo, pulados: plano.pulados, tentativas };
      console.log(JSON.stringify(msg, null, 2));
      log(saida, msg);
      process.exitCode = 10;
      return;
    }
    const inicio = Date.now();
    let r, gasto = {};
    if (passo.modo === "api") {
      r = await chamarApi(passo.provedor, passo.modelo, readFileSync(briefing, "utf8"));
      if (r.uso) gasto = { uso: r.uso, usd: custo.custoUsd(passo.modelo, r.uso, { porRequisicao: true }), fonte_usd: "tabela" };
    } else {
      const cli = det.provedores[passo.provedor].cli;
      const tmp = saida + `.${passo.provedor}.tmp`;
      r = rodar(cli, argsCli(passo.provedor, cli, passo.modelo, promptPara(briefing, escrever), escrever, tmp), { timeoutMs });
      const x = extrair(passo.provedor, cli, r, tmp);
      if (x.uso) {
        // O claude já calcula o próprio custo; para os outros, a tabela de preços (config/precos.json).
        const usd = x.usd ?? custo.custoUsd(passo.modelo, x.uso);
        gasto = { uso: x.uso, usd, fonte_usd: x.usd != null ? "cli" : usd != null ? "tabela" : null };
      }
      if (r.code === 0 && x.erro) { r.code = 1; r.err = x.erro; }
      if (r.code === 0) r.out = x.texto;
    }
    const seg = Math.round((Date.now() - inicio) / 1000);
    if (gasto.uso) {
      // Registra também chamadas que falharam: o token foi gasto do mesmo jeito.
      try {
        custo.registrar(arquivoCustos(briefing), {
          em: new Date().toISOString(), branch: branchAtual(), tarefa: basename(dirname(briefing)), papel,
          provedor: passo.provedor, modelo: passo.modelo, modo: passo.modo, ...gasto, segundos: seg, ok: r.code === 0,
          ...achadosDaRevisao(papel, r, op),
        });
      } catch {}
    }
    if (r.code === 0 && r.out.trim()) {
      const usdCab = gasto.usd != null ? ` usd=${gasto.usd} tokens=${custo.totalTokens(gasto.uso)}` : "";
      const cab = `<!-- orquestra: papel=${papel} provedor=${passo.provedor} modelo=${passo.modelo} modo=${passo.modo} segundos=${seg}${usdCab} em=${new Date().toISOString()} -->\n`;
      mkdirSync(dirname(saida), { recursive: true });
      writeFileSync(saida, cab + r.out.trim() + "\n");
      const ok = { acao: "feito", papel, provedor: passo.provedor, modelo: passo.modelo, modo: passo.modo, saida, segundos: seg,
        uso: gasto.uso ?? null, usd: gasto.usd ?? null, tentativas, pulados: plano.pulados };
      log(saida, ok);
      console.log(JSON.stringify(ok, null, 2));
      return;
    }
    if (bateuLimite(passo.provedor, r)) {
      const ate = marcarEsgotado(passo.provedor, horasDeEspera(passo.provedor, r), (r.err || r.out).trim());
      tentativas.push({ provedor: passo.provedor, modelo: passo.modelo, resultado: "limite", esgotado_ate: ate });
      continue; // próxima IA da fila
    }
    tentativas.push({ provedor: passo.provedor, modelo: passo.modelo, resultado: r.timedOut ? "tempo_esgotado" : "erro", codigo: r.code, detalhe: (r.err || r.out).trim().slice(-600) });
  }
  const fim = { acao: "ninguem_disponivel", papel, tentativas, pulados: plano.pulados,
    dica: "Todos esgotados ou com erro. Se você (o orquestrador) ainda tem limite, faça a tarefa você mesmo; senão, avise o usuário com o horário em que o primeiro limite volta." };
  log(saida, fim);
  console.log(JSON.stringify(fim, null, 2));
  process.exitCode = 20;
}

// ---------- saída para gente ----------
function mostrarDeteccao(d) {
  console.log(`Detectado em ${d.em}\n`);
  for (const p of PROVEDORES) {
    const x = d.provedores[p];
    const como = x.modo === "cli" ? `CLI ${x.cli}${x.versao ? ` (${x.versao})` : ""}` : x.modo === "api" ? `API (${x.chave_api})` : "não liberado";
    const lim = x.esgotado_ate ? `  ⚠ limite esgotado até ${x.esgotado_ate}` : "";
    console.log(`${x.disponivel ? "✓" : "✗"} ${x.nome}: ${como}${x.logado === false ? " (CLI instalada, mas sem login)" : ""}${lim}`);
    if (x.disponivel) console.log(`    máximo=${x.niveis.maximo ?? "-"}  forte=${x.niveis.forte ?? "-"}  equilibrado=${x.niveis.equilibrado ?? "-"}  rápido=${x.niveis.rapido ?? "-"}`);
  }
}

// ---------- custo ----------
// Resume .orquestra/custos.jsonl: por padrão só a branch atual (o PR que você está fazendo).
function mostrarCusto(op) {
  const todas = custo.lerRegistro(arquivoCustos());
  const branch = op.todas ? null : typeof op.branch === "string" ? op.branch : branchAtual();
  const chamadas = todas.filter((c) => (!branch || c.branch === branch) && (!op.desde || c.em >= op.desde));
  const res = custo.resumir(chamadas);
  if (op.json) return console.log(JSON.stringify({ branch, ...res }, null, 2));
  if (op.bloco) return console.log(custo.bloco(res));
  if (op.publicar) return publicarNoPr(branch, res);
  if (!chamadas.length) return console.log(`Nenhuma chamada registrada${branch ? ` na branch ${branch}` : ""}.`);
  console.log(`Custo de IA${branch ? ` na branch ${branch}` : ""}: US$ ${res.total_usd} em ${res.chamadas} chamada(s) (preço de API)\n`);
  for (const x of res.por_ia) console.log(`  ${x.provedor.padEnd(10)} ${x.modelo.padEnd(24)} ${String(x.chamadas).padStart(3)}x  ${String(x.tokens).padStart(10)} tokens  US$ ${x.usd}`);
  if (res.sem_preco) console.log(`\n  ${res.sem_preco} chamada(s) sem preço em config/precos.json ficaram fora do total.`);
}

// Põe (ou atualiza) o bloco de custo no corpo do PR aberto da branch. Precisa do gh logado.
function publicarNoPr(branch, res) {
  if (!branch) throw new Error("não sei a branch; use --branch <nome>");
  const v = spawnSync("gh", ["pr", "view", branch, "--json", "number,body"], { encoding: "utf8", shell: WIN });
  if (v.status !== 0) throw new Error(`não achei PR aberto para ${branch} (gh pr view): ${(v.stderr || "").trim().slice(0, 200)}`);
  const pr = JSON.parse(v.stdout);
  const arq = join(pastaOrquestra(), `corpo-pr-${pr.number}.md`);
  mkdirSync(dirname(arq), { recursive: true });
  writeFileSync(arq, custo.corpoComBloco(pr.body, custo.bloco(res)));
  const e = spawnSync("gh", ["pr", "edit", String(pr.number), "--body-file", arq], { encoding: "utf8", shell: WIN });
  if (e.status !== 0) throw new Error(`gh pr edit falhou: ${(e.stderr || "").trim().slice(0, 200)}`);
  console.log(`PR #${pr.number}: custo de IA atualizado (US$ ${res.total_usd}, ${res.chamadas} chamada(s)).`);
}

// Para o orquestrador anotar o que ele mesmo gastou (a parte que fez sem chamar outra IA).
function registrarManual(op) {
  const provedor = prov(op.provedor);
  if (!provedor || !op.modelo) throw new Error("use --provedor <p> --modelo <id>");
  const uso = { entrada: Number(op.entrada) || 0, cache_leitura: Number(op["cache-leitura"]) || 0, cache_escrita: Number(op["cache-escrita"]) || 0, saida: Number(op.saida) || 0 };
  const usd = op.usd != null ? Number(op.usd) : custo.custoUsd(op.modelo, uso);
  const linha = { em: new Date().toISOString(), branch: branchAtual(), tarefa: op.tarefa ?? "orquestrador", papel: op.papel ?? "orquestrar",
    provedor, modelo: op.modelo, modo: "eu", uso, usd, fonte_usd: op.usd != null ? "informado" : usd != null ? "tabela" : null };
  custo.registrar(arquivoCustos(), linha);
  console.log(`registrado: ${provedor}/${op.modelo} US$ ${usd ?? "sem preço"}`);
}

// ---------- main ----------
const { pos, op } = args(process.argv.slice(2));
const cmd = pos[0];
try {
  if (cmd === "detectar") { const d = detectar(); op.json ? console.log(JSON.stringify(d, null, 2)) : mostrarDeteccao(d); }
  else if (cmd === "status") { mostrarDeteccao(detectado()); }
  else if (cmd === "rotear") {
    const r = rotear(pos[1], { eu: prov(op.eu), autor: prov(op.autor), so: prov(op.so), modelo: op.modelo });
    if (op.json) console.log(JSON.stringify(r, null, 2));
    else {
      console.log(`Papel: ${r.papel} (nível ${r.nivel})\nPor quê: ${r.por_que}\n`);
      r.rota.forEach((x, i) => console.log(`${i + 1}. ${x.provedor} · ${x.modelo} · ${x.modo === "eu" ? "você mesmo faz" : x.modo}`));
      if (!r.rota.length) console.log("Ninguém disponível.");
      r.pulados.forEach((x) => console.log(`   pulado: ${x.provedor} (${x.motivo})`));
    }
  }
  else if (cmd === "chamar") await chamar(pos[1], op);
  else if (cmd === "esgotado") { const ate = marcarEsgotado(prov(pos[1]), parseFloat(op.horas) || catalogo().provedores[prov(pos[1])].espera_padrao_horas, op.motivo || "marcado à mão"); console.log(`${prov(pos[1])} esgotado até ${ate}`); }
  else if (cmd === "liberar") { liberar(prov(pos[1])); console.log(`${prov(pos[1])} liberado`); }
  else if (cmd === "custo") mostrarCusto(op);
  else if (cmd === "registrar") registrarManual(op);
  else if (cmd === "papeis") { for (const [k, v] of Object.entries(catalogo().papeis)) console.log(`${k.padEnd(16)} ${v.nivel.padEnd(12)} ${v.ordem.join(" > ")}  — ${v.o_que_e}`); }
  else { console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 17).map((l) => l.replace(/^\/\/ ?/, "")).join("\n")); process.exitCode = cmd ? 1 : 0; }
} catch (e) { console.error(`erro: ${e.message}`); process.exitCode = 1; }
