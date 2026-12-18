#!/usr/bin/env node
// Forja: instala as skills do kit no projeto atual ou no computador inteiro. Sem dependências.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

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
        simular: { type: "boolean" }, ajuda: { type: "boolean", short: "h" }, help: { type: "boolean" },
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
    console.log(`   ${b.repo ? `skills de ${b.repo.replace(/\.git$/, "")}` : b.skills.join(", ")}`);
  }
}

function subpastas(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(dir, d.name, "SKILL.md")))
    .map((d) => join(dir, d.name));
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

function baixar(repo, tmp) {
  const r = spawnSync("git", ["clone", "--quiet", "--depth", "1", repo, tmp], { encoding: "utf8" });
  if (r.error || r.status !== 0) throw new Error((r.error?.message ?? r.stderr).trim());
  return subpastas(join(tmp, "skills"));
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

async function init(op) {
  const ias = lista(op.ia);
  if (!ias.length || ias.some((i) => !Object.hasOwn(PASTAS, i))) throw new ErroDeUso("--ia aceita claude, agents ou claude,agents.");
  const escolha = op.tudo ? BLOCOS : op.blocos !== undefined ? acharBlocos(op.blocos) : await perguntar(op);
  const base = op.global ? homedir() : process.cwd();

  const tmp = mkdtempSync(join(tmpdir(), "forja-"));
  const vistas = new Set();
  const prontos = [];
  let mantidas = 0, falhas = 0;
  try {
    for (const b of escolha) {
      console.log(`\n${b.id}. ${b.nome}`);
      let origens;
      try {
        origens = b.repo ? baixar(b.repo, join(tmp, b.slug)) : b.skills.map((s) => join(RAIZ, "skills", s));
        if (!origens.length) throw new Error("nenhuma skill encontrada no repositório");
      } catch (e) {
        falhas++;
        console.error(`   FALHOU: não consegui baixar as skills (${e.message})`);
        continue;
      }
      prontos.push(b);
      for (const o of origens) {
        const nome = basename(o);
        if (vistas.has(nome)) { console.log(`   ${nome}: já veio em outro bloco`); continue; }
        vistas.add(nome);
        for (const ia of ias) {
          const r = instalar(o, join(base, PASTAS[ia], nome), op);
          if (r === "mantida") mantidas++;
          console.log(`   ${nome}: ${r} (${PASTAS[ia]})`);
        }
      }
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }

  if (op.simular) console.log("\nSimulação: nada foi gravado.");
  if (mantidas) console.log(`\n${mantidas} já existiam com conteúdo diferente e não mexi. Para trocar, use --forcar.`);
  if (prontos.length) {
    console.log("\nPara começar:");
    for (const b of prontos) console.log(`   ${b.nome}: ${b.comece}`);
    const seu = prontos.flatMap((b) => b.com_voce.map((t) => `   [${b.nome}] ${t}`));
    if (seu.length) console.log(`\nO que fica com você em cada projeto:\n${seu.join("\n")}`);
  }
  if (falhas) process.exitCode = 1;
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
