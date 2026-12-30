#!/usr/bin/env node
// Forja: instala as skills do kit no projeto atual ou no computador inteiro. Sem dependências.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { registrarVersao, VERSAO } from "../skills/registrar-aprendizado/scripts/atualizar.mjs";
import { LIGAR } from "../skills/forja/scripts/trilho.mjs";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { blocos: BLOCOS } = JSON.parse(readFileSync(join(RAIZ, "catalogo.json"), "utf8"));
const PASTAS = { claude: ".claude/skills", agents: ".agents/skills" };

const AJUDA = `Forja: kit de skills para qualquer IA que leia SKILL.md

  forja init      escolhe os blocos e instala
  forja listar    mostra os blocos e o que tem em cada um

Opções do init:
  --tudo          instala todos os blocos
  --blocos 1,4    instala só esses (número ou nome: decisao, rotina...)
  --global        instala no computador inteiro, e não só neste projeto
  --ia <qual>     claude, agents (Codex, Gemini, Copilot) ou as duas (padrão)
  --sem-diario    não liga o diário da Forja (docs/forja/diario.md, gancho e regra no CLAUDE.md)
  --sem-regras    não liga o registro de regras de negócio (instrução no CLAUDE.md e gancho)
  --sem-tempo     não liga as travas do /tempo
  --sem-trava     não liga a trava contra comando que apaga sem volta
  --sem-trilho    não liga a condução por etapas (ganchos e instrução no CLAUDE.md)
  --sem-aviso     não avisa, ao abrir a sessão, que saiu versão nova da Forja
  --forcar        troca skills que já existem e estão diferentes
  --simular       mostra o que faria, sem gravar nada`;

class ErroDeUso extends Error {}

function lerArgs() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        tudo: { type: "boolean" }, blocos: { type: "string" }, global: { type: "boolean" },
        ia: { type: "string", default: "claude,agents" }, forcar: { type: "boolean" },
        "sem-diario": { type: "boolean" }, "sem-tempo": { type: "boolean" }, "sem-aviso": { type: "boolean" }, "sem-regras": { type: "boolean" }, "sem-trilho": { type: "boolean" }, "sem-trava": { type: "boolean" }, simular: { type: "boolean" }, ajuda: { type: "boolean", short: "h" }, help: { type: "boolean" },
      },
    });
  } catch (e) { throw new ErroDeUso(e.message); }
}

const lista = (t) => t.split(/[\s,]+/).filter(Boolean);

function acharBlocos(texto) {
  const achados = lista(texto).map((x) => {
    const b = BLOCOS.find((b) => String(b.id) === x || b.slug === x.toLowerCase());
    if (!b) throw new ErroDeUso(`Não conheço o bloco "${x}". Rode "forja listar".`);
    return b;
  });
  if (!achados.length) throw new ErroDeUso("Nenhum bloco escolhido.");
  return BLOCOS.filter((b) => achados.includes(b));
}

function listar() {
  for (const b of BLOCOS) {
    console.log(`${b.id}. ${b.nome} (${b.slug}): ${b.resumo}`);
    console.log(`   ${b.skills.join(", ")}`);
  }
}

function arquivos(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? arquivos(join(dir, d.name)) : [join(dir, d.name)]);
}

// O npm descarta arquivos .gitignore do pacote; no kit eles se chamam _gitignore.
const nomeFinal = (rel) => (basename(rel) === "_gitignore" ? join(dirname(rel), ".gitignore") : rel);

function igual(origem, destino) {
  const a = arquivos(origem).map((f) => relative(origem, f));
  const b = new Set(arquivos(destino).map((f) => relative(destino, f)));
  return a.length === b.size && a.every((f) =>
    b.has(nomeFinal(f)) && readFileSync(join(origem, f)).equals(readFileSync(join(destino, nomeFinal(f)))));
}

function instalar(origem, destino, { forcar, simular }) {
  const existe = existsSync(destino);
  if (existe && igual(origem, destino)) return "igual";
  if (existe && !forcar) return "mantida";
  if (!simular) {
    // Copia ao lado e só então troca, para nunca deixar uma skill pela metade.
    const novo = `${destino}.forja-novo`;
    rmSync(novo, { recursive: true, force: true });
    mkdirSync(dirname(destino), { recursive: true });
    cpSync(origem, novo, { recursive: true });
    for (const f of arquivos(novo)) {
      const final = join(novo, nomeFinal(relative(novo, f)));
      if (final !== f) renameSync(f, final);
    }
    rmSync(destino, { recursive: true, force: true });
    renameSync(novo, destino);
  }
  return existe ? "trocada" : "instalada";
}

// Diário e travas só valem ligados no projeto: o script da própria skill faz isso.
function ligar(base, ias, skill, script, acao) {
  const arq = ias.map((ia) => join(base, PASTAS[ia], skill, "scripts", script)).find(existsSync);
  if (!arq) return;
  const r = spawnSync(process.execPath, [arq, acao], { cwd: base, encoding: "utf8" });
  console.log(`\n${(r.status === 0 ? r.stdout : `Não liguei (${skill}): ${r.stderr}`).trim()}`);
}

async function perguntar(op) {
  if (!process.stdin.isTTY) throw new ErroDeUso("Sem terminal para perguntar. Use --tudo ou --blocos 1,4.");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log("Forja: o que você quer instalar?\n");
    listar();
    const r = (await rl.question("\nNúmeros separados por vírgula, ou Enter para tudo: ")).trim();
    const escolha = r ? acharBlocos(r) : BLOCOS;
    if (!op.global) {
      const g = await rl.question(`Onde? Enter = só neste projeto (${process.cwd()}), g = computador inteiro: `);
      op.global = g.trim().toLowerCase() === "g";
    }
    return escolha;
  } finally { rl.close(); }
}

function mostrarLigados(base, vistas) {
  const settings = existsSync(join(base, ".claude/settings.json")) ? readFileSync(join(base, ".claude/settings.json"), "utf8") : "";
  const partes = LIGAR.filter(([skill]) => vistas.has(skill)).map(([, nome, wf, como]) =>
    ({ nome, como, ligado: wf.some((w) => existsSync(join(base, `.github/workflows/${w}.yml`))) }));
  const gemini = existsSync(join(base, ".agents/hooks.json")) ? readFileSync(join(base, ".agents/hooks.json"), "utf8") : "";
  const ligados = [...(existsSync(join(base, "docs/forja/diario.md")) ? ["Diário da Forja"] : []),
    ...(settings.includes("trava.mjs") ? ["Trava contra comando que apaga sem volta"] : []), ...(settings.includes("trilho.mjs") ? ["Condução por etapas"] : []), ...(settings.includes("atualizar.mjs") ? ["Aviso de versão nova"] : []), ...(settings.includes("tempo.mjs") ? ["Travas do /tempo"] : []),
    ...(["CLAUDE.md", "AGENTS.md"].some((f) => existsSync(join(base, f)) && readFileSync(join(base, f), "utf8").includes("forja:regras:inicio")) ? ["Registro de regras de negócio"] : []),
    ...partes.filter((p) => p.ligado).map((p) => p.nome)];
  const falta = partes.filter((p) => !p.ligado);
  if (ligados.length) console.log(`\nJá funciona sozinho: ${ligados.join(", ")}.`);
  const noGemini = [["forja-trava", "trava contra comando que apaga sem volta"], ["forja-trilho", "condução por etapas"]].filter(([n]) => gemini.includes(n)).map(([, t]) => t);
  if (noGemini.length) console.log(`No Antigravity (Gemini) também: ${noGemini.join(" e ")}. Confie na pasta do projeto quando ele perguntar.`);
  if (falta.length) console.log(`\nAINDA DESLIGADO (instalar a skill não liga):\n${falta.map((p) => `   ${p.nome}: ${p.como}`).join("\n")}`);
  if (falta.length) console.log("\nSe foi uma IA que rodou este comando: mostre esta lista ao usuário e pergunte o que ele quer ligar.");
}

async function init(op) {
  const ias = lista(op.ia);
  if (!ias.length || ias.some((i) => !Object.hasOwn(PASTAS, i))) throw new ErroDeUso("--ia aceita claude, agents ou claude,agents.");
  const escolha = op.tudo ? BLOCOS : op.blocos !== undefined ? acharBlocos(op.blocos) : await perguntar(op);
  const base = op.global ? homedir() : process.cwd();

  const vistas = new Set();
  let mantidas = 0;
  for (const b of escolha) {
    console.log(`\n${b.id}. ${b.nome}`);
    for (const nome of b.skills) {
      if (vistas.has(nome)) { console.log(`   ${nome}: já veio em outro bloco`); continue; }
      vistas.add(nome);
      for (const ia of ias) {
        const r = instalar(join(RAIZ, "skills", nome), join(base, PASTAS[ia], nome), op);
        if (r === "mantida") mantidas++;
        console.log(`   ${nome}: ${r} (${PASTAS[ia]})`);
      }
    }
  }

  if (!op.simular && !op.global) {
    // Só faz sentido guardar a versão onde há quem a leia.
    if (vistas.has("registrar-aprendizado") || existsSync(join(base, VERSAO))) {
      const git = existsSync(join(RAIZ, ".git")) ? spawnSync("git", ["rev-parse", "HEAD"], { cwd: RAIZ, encoding: "utf8" }).stdout?.trim() : "";
      registrarVersao(base, { commit: git || undefined, blocos: escolha.map((b) => b.id), ias });
    }
    if (!op["sem-aviso"] && vistas.has("registrar-aprendizado") && ias.includes("claude")) ligar(base, ["claude"], "registrar-aprendizado", "atualizar.mjs", "ligar");
    if (!op["sem-trava"] && vistas.has("registrar-aprendizado")) ligar(base, ias, "registrar-aprendizado", "trava.mjs", "ligar");
    if (!op["sem-diario"] && vistas.has("registrar-aprendizado")) ligar(base, ias, "registrar-aprendizado", "diario.mjs", "instalar");
    if (!op["sem-regras"] && vistas.has("regras-de-negocio")) ligar(base, ias, "regras-de-negocio", "regras.mjs", "ligar");
    if (!op["sem-trilho"] && vistas.has("forja")) ligar(base, ias, "forja", "trilho.mjs", "ligar");
    // As travas são ganchos do Claude Code: nas outras IAs não há o que ligar.
    if (!op["sem-tempo"] && vistas.has("tempo") && ias.includes("claude")) ligar(base, ["claude"], "tempo", "tempo.mjs", "ligar");
  }
  if (op.simular) console.log("\nSimulação: nada foi gravado.");
  if (mantidas) console.log(`\n${mantidas} já existiam com conteúdo diferente e não mexi. Para trocar, use --forcar.`);
  console.log("\nPara começar:");
  for (const b of escolha) console.log(`   ${b.nome}: ${b.comece}`);
  const seu = escolha.flatMap((b) => b.com_voce.map((t) => `   [${b.nome}] ${t}`));
  if (seu.length) console.log(`\nO que fica com você em cada projeto:\n${seu.join("\n")}`);
  if (!op.simular && !op.global) mostrarLigados(base, vistas);
}

try {
  const { values, positionals } = lerArgs();
  const [cmd] = positionals;
  if (values.ajuda || values.help || !cmd) console.log(AJUDA);
  else if (cmd === "listar") listar();
  else if (cmd === "init") await init(values);
  else throw new ErroDeUso(`Comando desconhecido: ${cmd}\n\n${AJUDA}`);
} catch (e) {
  console.error(e instanceof ErroDeUso ? e.message : e);
  process.exitCode = e instanceof ErroDeUso ? 2 : 1;
}
