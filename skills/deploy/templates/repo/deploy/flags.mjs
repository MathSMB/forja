#!/usr/bin/env node
// deploy · feature flags: ligar e desligar sem deploy, achar as vencidas e reagir a um alerta. Sem IA.
//
//   node deploy/flags.mjs conferir               valida flags/flags.json e lista as vencidas
//   node deploy/flags.mjs ligar|desligar <nome> [motivo]
//   node deploy/flags.mjs incidente              desliga as suspeitas de um alerta (só no CI)
//   node deploy/flags.mjs vencidas               abre ou atualiza a issue das vencidas (só no CI)
//
// flags/flags.json é o cadastro (dono, data para remover), igual para toda ferramenta. O liga e desliga fica
// na ferramenta de `flags.ferramenta` do deploy/config.json:
//   arquivo, flagd   flags.json no ramo `flags.ramo`, no formato do flagd; o app lê de lá em execução
//   unleash          API de administração (UNLEASH_URL e UNLEASH_TOKEN)
//   growthbook       API REST (GROWTHBOOK_URL e GROWTHBOOK_TOKEN)
//   outra            edite a função `outra` abaixo
// Instalado pela skill deploy do kit Forja.
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const NOME = /^[a-zA-Z0-9][\w.-]{0,99}$/, DATA = /^\d{4}-\d{2}-\d{2}$/;
const hoje = () => new Date().toISOString().slice(0, 10);
const dataReal = (d) => DATA.test(d ?? "") && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);

export function conferir(cadastro, dia = hoje()) {
  const erros = [], lista = cadastro?.flags;
  if (!Array.isArray(lista)) return { erros: ['flags/flags.json precisa da lista "flags"'], vencidas: [] };
  for (const f of lista) {
    const n = f?.nome ?? "(sem nome)";
    if (!NOME.test(f?.nome ?? "")) erros.push(`${n}: nome só com letras, números, ponto, hífen e _`);
    if (!String(f?.descricao ?? "").trim()) erros.push(`${n}: falta "descricao"`);
    if (!String(f?.dono ?? "").trim()) erros.push(`${n}: falta "dono" (login do GitHub)`);
    if (!dataReal(f?.criada)) erros.push(`${n}: "criada" no formato AAAA-MM-DD`);
    if (!f?.permanente && !dataReal(f?.remover_ate)) erros.push(`${n}: "remover_ate" no formato AAAA-MM-DD (ou "permanente": true)`);
  }
  if (new Set(lista.map((f) => f?.nome)).size !== lista.length) erros.push("há nome repetido");
  return { erros, vencidas: lista.filter((f) => !f?.permanente && dataReal(f?.remover_ate) && f.remover_ate < dia) };
}

// --- formato do flagd (ferramentas arquivo e flagd)
const valor = (f, v = f?.defaultVariant) => f?.variants?.[v];
export const ligada = (f) => !!f && f.state !== "DISABLED" && ((valor(f) !== undefined && valor(f) !== false) || Object.keys(f.targeting ?? {}).length > 0);
export function mudar(estado, nome, ligar) {
  const flags = { ...(estado.flags ?? {}) }, f = flags[nome] ?? { variants: { on: true, off: false } };
  const desligado = Object.keys(f.variants).find((v) => f.variants[v] === false) ?? (f.variants.off !== undefined ? "off" : null);
  const ligado = Object.keys(f.variants).find((v) => f.variants[v] === true) ?? "on";
  const alvo = ligar ? ligado : desligado;
  if (alvo === null || !(alvo in f.variants)) throw new Error(`a flag ${nome} não tem variante para ${ligar ? "ligar" : "desligar"}`);
  const { targeting: _, ...resto } = f; // a regra de público sai junto: desligada é para todo mundo
  flags[nome] = { ...resto, state: "ENABLED", defaultVariant: alvo };
  return { ...estado, flags };
}
/** Ligadas agora que, no começo da janela, estavam desligadas ou tinham outro público. */
export const recentes = (antes, agora) => Object.keys(agora?.flags ?? {})
  .filter((n) => ligada(agora.flags[n]) && JSON.stringify(antes?.flags?.[n]) !== JSON.stringify(agora.flags[n]));

function principal([acao, nome, ...resto]) {
  const cfg = JSON.parse(readFileSync("deploy/config.json", "utf8")).flags ?? {}, cadastro = existsSync("flags/flags.json") ? JSON.parse(readFileSync("flags/flags.json", "utf8")) : { flags: [] };
  const env = process.env, repo = env.GITHUB_REPOSITORY, ramo = cfg.ramo ?? "forja-flags", noRamo = ["arquivo", "flagd"].includes(cfg.ferramenta);
  const gh = (args, corpo) => execFileSync("gh", [...args, ...(corpo ? ["--input", "-"] : [])], { encoding: "utf8", input: corpo ? JSON.stringify(corpo) : undefined, stdio: ["pipe", "pipe", "pipe"], maxBuffer: 32e6 });
  const api = (caminho, metodo = "GET", corpo) => JSON.parse(gh(["api", "-X", metodo, `repos/${repo}/${caminho}`], corpo) || "null");
  const tentar = (f) => { try { return f(); } catch (e) { if (/HTTP 404|Not Found|No commit found/i.test(`${e.stderr ?? ""}${e.message}`)) return null; throw e; } };
  const ler = (ref) => { const c = tentar(() => api(`contents/flags.json?ref=${encodeURIComponent(ref)}`)); return c && { sha: c.sha, estado: JSON.parse(Buffer.from(c.content, "base64").toString("utf8")) }; };
  const saida = (k, v) => { console.log(`${k}=${v}`); if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `${k}=${v}\n`); };
  const http = (metodo, url, token, corpo) => {
    if (!url || !token) throw new Error(`faltam a URL ou o token da ferramenta ${cfg.ferramenta} (veja references/flags.md da skill deploy)`);
    // o cabeçalho vai pela entrada padrão, para o token não aparecer na lista de processos
    execFileSync("curl", ["-sSf", "--max-time", "20", "-X", metodo, "-K", "-", ...(corpo ? ["-H", "Content-Type: application/json", "-d", JSON.stringify(corpo)] : []), url], { input: `header = "Authorization: ${token}"\n`, stdio: ["pipe", "ignore", "inherit"] });
  };
  const outra = () => { throw new Error("ferramenta de flags sem adaptador: escreva a função `outra` em deploy/flags.mjs"); };
  const base = (u) => String(u ?? "").replace(/\/$/, "");

  function trocar(n, ligar, motivo) {
    if (!NOME.test(n ?? "")) throw new Error("nome de flag inválido");
    if (!cadastro.flags.some((f) => f.nome === n)) throw new Error(`a flag ${n} não está em flags/flags.json: cadastre com dono e data para remover`);
    if (noRamo) {
      const atual = ler(ramo), texto = `${JSON.stringify(mudar(atual?.estado ?? { flags: {} }, n, ligar), null, 2)}\n`, message = `${ligar ? "ligar" : "desligar"}: ${n}${motivo ? `\n\n${motivo}` : ""}`;
      if (atual) return void api("contents/flags.json", "PUT", { message, branch: ramo, sha: atual.sha, content: Buffer.from(texto).toString("base64") });
      // o ramo nasce sem histórico: só guarda o estado das flags
      const tree = api("git/trees", "POST", { tree: [{ path: "flags.json", mode: "100644", type: "blob", content: texto }] }).sha;
      return void api("git/refs", "POST", { ref: `refs/heads/${ramo}`, sha: api("git/commits", "POST", { message, tree, parents: [] }).sha });
    }
    const id = encodeURIComponent(n), ambiente = cfg.ambiente ?? "production";
    if (cfg.ferramenta === "unleash") return http("POST", env.UNLEASH_URL && `${base(env.UNLEASH_URL)}/api/admin/projects/${encodeURIComponent(cfg.projeto ?? "default")}/features/${id}/environments/${encodeURIComponent(ambiente)}/${ligar ? "on" : "off"}`, env.UNLEASH_TOKEN);
    // o GrowthBook marcou esta rota como antiga e sugere a v2; confira na documentação da sua versão
    if (cfg.ferramenta === "growthbook") return http("POST", env.GROWTHBOOK_URL && `${base(env.GROWTHBOOK_URL)}/api/v1/features/${id}/toggle`, env.GROWTHBOOK_TOKEN && `Bearer ${env.GROWTHBOOK_TOKEN}`, { reason: motivo || "Forja", environments: { [ambiente]: ligar } });
    return outra(n, ligar, motivo);
  }
  const abrirIssue = (label, titulo, corpo) => {
    gh(["label", "create", label, "--color", "D93F0B", "--force", "--repo", repo]);
    const aberta = JSON.parse(gh(["issue", "list", "--repo", repo, "--label", label, "--state", "open", "--limit", "1", "--json", "number"]) || "[]")[0];
    if (aberta) gh(["issue", "comment", String(aberta.number), "--repo", repo, "--body", corpo]);
    else gh(["issue", "create", "--repo", repo, "--label", label, "--title", titulo, "--body", corpo]);
  };

  if (acao === "conferir" || acao === "vencidas") {
    const { erros, vencidas } = conferir(cadastro);
    if (erros.length) { console.error(erros.map((e) => `✗ ${e}`).join("\n")); process.exitCode = 1; return; }
    const lista = vencidas.map((f) => `- \`${f.nome}\`: venceu em ${f.remover_ate}, dono ${f.dono}. ${String(f.descricao).replace(/[\r\n]+/g, " ")}`).join("\n");
    console.log(lista ? `${acao === "conferir" ? "::warning::" : ""}${vencidas.length} flag(s) vencida(s)\n${lista}` : `✓ ${cadastro.flags.length} flag(s), nenhuma vencida.`);
    if (acao === "vencidas" && lista) abrirIssue("flag-vencida", "Flags que já deviam ter saído do código", `Passaram da data em \`flags/flags.json\`:\n\n${lista}\n\nFuncionalidade aprovada: tire o \`if\` da flag e o caminho antigo. Desistiu dela: tire o código novo. Precisa de mais tempo: mude a data, com o motivo no PR.`);
    return;
  }
  if (!cfg.ativo) { console.log("Flags desligadas no deploy/config.json."); if (acao === "incidente") saida("desligadas", ""); return; }
  if (acao === "ligar" || acao === "desligar") { trocar(nome, acao === "ligar", resto.join(" ")); console.log(`✓ ${nome}: ${acao === "ligar" ? "ligada" : "desligada"}`); return; }
  if (acao === "incidente") {
    // Quem é suspeita: a flag que o alerta cita (label `flag`) e, no ramo, as mexidas dentro da janela.
    const pode = (n) => cadastro.flags.some((f) => f.nome === n && f.desligar_no_incidente !== false);
    let alvos = [env.FLAG_DO_ALERTA].filter(Boolean);
    if (!alvos.length && noRamo) {
      const agora = ler(ramo), corte = new Date(Date.now() - (cfg.janela_minutos ?? 60) * 60_000).toISOString();
      const velho = tentar(() => api(`commits?sha=${encodeURIComponent(ramo)}&until=${corte}&per_page=1`))?.[0];
      alvos = recentes(velho ? ler(velho.sha)?.estado : null, agora?.estado);
    }
    alvos = alvos.filter((n) => NOME.test(n) && pode(n));
    const feitas = [];
    for (const n of alvos) { try { trocar(n, false, `alerta ${env.ALERTA ?? ""}`); feitas.push(n); } catch (e) { console.log(`::warning::não consegui desligar ${n}: ${e.message}`); } }
    saida("desligadas", feitas.join(" "));
    if (feitas.length) { // o aviso não pode derrubar o que já foi feito
      try { abrirIssue("flag-desligada", `Flag desligada por alerta: ${feitas.join(", ")}`, `O alerta **${String(env.ALERTA ?? "manual").replace(/[^\p{L}\p{N} ._-]/gu, "")}** disparou, e desliguei ${feitas.map((n) => `\`${n}\``).join(", ")}.\n\nCorrija o código antes de ligar de novo (Actions > flags > Run workflow).`); }
      catch (e) { console.log(`::warning::flag desligada, mas não consegui abrir a issue: ${e.message}`); }
    }
    return;
  }
  console.error("uso: flags.mjs conferir | vencidas | incidente | ligar <nome> | desligar <nome> [motivo]"); process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { principal(process.argv.slice(2)); } catch (e) { console.error(`::error::${e.message}`); process.exitCode = 1; }
}
