#!/usr/bin/env node
// Testes instáveis: acha o teste que falha e depois passa sem mudança no código e abre uma issue
// quando isso se repete. Instalado pela skill testes. Sem dependências (Node 18+).
//
//   resumir <junit.xml...>   no CI, logo depois dos testes: grava reports/testes-resultado.json
//                            com o resultado de cada teste nesta execução
//   detectar                 no workflow testes-instaveis: lê os resultados guardados pelas
//                            execuções dos últimos dias e abre ou atualiza as issues
//
// "Sem mudança no código" quer dizer mesmo commit testado (github.sha, que num PR é o commit de
// merge com a branch principal). Um episódio é um commit em que o teste falhou numa execução e
// passou em outra (ou oscilou dentro da mesma, quando o runner repete o teste).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { inflateRawSync } from "node:zlib";

const PREFIXO_ARTEFATO = "testes-resultado-";

// ---------------------------------------------------------------------------------------------
// resumir: JUnit XML -> { teste: "passou" | "falhou" | "oscilou" }

const ENTIDADES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const desescapar = (t) => t.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
  e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1))
    : ENTIDADES[e] ?? m);
const atributo = (attrs, nome) => {
  const m = attrs.match(new RegExp(`\\s${nome}\\s*=\\s*("([^"]*)"|'([^']*)')`));
  return m ? desescapar(m[2] ?? m[3]) : "";
};

export function lerJunit(xml) {
  const testes = {};
  const re = /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g;
  for (const [, attrs, , corpo = ""] of xml.matchAll(re)) {
    const nome = atributo(attrs, "name");
    if (!nome) continue;
    const grupo = atributo(attrs, "file") || atributo(attrs, "classname");
    const id = grupo && grupo !== nome ? `${grupo} › ${nome}` : nome;
    if (/<skipped\b/.test(corpo)) continue;
    const status = /<(failure|error)\b/.test(corpo) ? "falhou" : "passou";
    // O mesmo teste aparece mais de uma vez quando o runner repete (retry): se um passou e outro
    // falhou, ele oscilou nesta mesma execução.
    testes[id] = testes[id] && testes[id] !== status ? "oscilou" : status;
  }
  return testes;
}

function resumir(arquivos, saida) {
  const testes = {};
  for (const f of arquivos) {
    if (!existsSync(f)) { console.log(`Sem relatório JUnit em ${f}; nada a resumir.`); continue; }
    for (const [id, s] of Object.entries(lerJunit(readFileSync(f, "utf8"))))
      testes[id] = testes[id] && testes[id] !== s ? "oscilou" : s;
  }
  if (!Object.keys(testes).length) return console.log("Nenhum teste no JUnit; nada a guardar.");
  const e = process.env;
  const resultado = {
    versao: 1, sha: e.GITHUB_SHA ?? "", ref: e.GITHUB_HEAD_REF || e.GITHUB_REF_NAME || "",
    run_id: Number(e.GITHUB_RUN_ID ?? 0), tentativa: Number(e.GITHUB_RUN_ATTEMPT ?? 1),
    job: e.GITHUB_JOB ?? "", criado_em: new Date().toISOString(), testes,
  };
  mkdirSync(dirname(saida), { recursive: true });
  writeFileSync(saida, JSON.stringify(resultado));
  const n = Object.values(testes);
  console.log(`${n.length} testes resumidos (${n.filter((s) => s !== "passou").length} falharam) em ${saida}.`);
}

// ---------------------------------------------------------------------------------------------
// detectar: junta os resultados por commit e acha os episódios

export function acharInstaveis(resultados) {
  const porTeste = new Map(); // id -> { falhas, execucoes, porSha: Map(sha -> {falhou:[], passou:[], ref}) }
  for (const r of resultados) {
    if (!r?.sha || !r.testes) continue;
    for (const [id, status] of Object.entries(r.testes)) {
      let t = porTeste.get(id);
      if (!t) porTeste.set(id, (t = { id, falhas: 0, execucoes: 0, porSha: new Map() }));
      t.execucoes++;
      let c = t.porSha.get(r.sha);
      if (!c) t.porSha.set(r.sha, (c = { sha: r.sha, ref: r.ref, falhou: [], passou: [] }));
      const exec = { run_id: r.run_id, tentativa: r.tentativa, criado_em: r.criado_em };
      if (status !== "passou") { t.falhas++; c.falhou.push(exec); }
      if (status !== "falhou") c.passou.push(exec);
    }
  }
  const instaveis = [];
  for (const t of porTeste.values()) {
    const episodios = [...t.porSha.values()].filter((c) => c.falhou.length && c.passou.length);
    if (!episodios.length) continue;
    const ultimo = episodios.flatMap((c) => [...c.falhou, ...c.passou]).map((x) => x.criado_em).sort().at(-1);
    instaveis.push({ id: t.id, falhas: t.falhas, execucoes: t.execucoes, episodios, ultimo });
  }
  return instaveis.sort((a, b) => b.episodios.length - a.episodios.length || b.falhas - a.falhas);
}

const marca = (id) => createHash("sha1").update(id).digest("hex").slice(0, 16);

export function corpoDaIssue(t, { dias, servidor, repo }) {
  const execucao = (x) => `[${x.tentativa > 1 ? `tentativa ${x.tentativa}` : "execução"}](${servidor}/${repo}/actions/runs/${x.run_id}${x.tentativa > 1 ? `/attempts/${x.tentativa}` : ""})`;
  const linhas = t.episodios.map((c) =>
    `| \`${c.sha.slice(0, 7)}\` | ${c.ref || "-"} | ${c.falhou.map(execucao).join(", ")} | ${c.passou.map(execucao).join(", ")} |`);
  return [
    `<!-- teste-instavel: ${marca(t.id)} -->`,
    `<!-- episodios: ${t.episodios.length} -->`,
    `O teste abaixo falhou e depois passou **sem mudança no código** em **${t.episodios.length}** commits nos últimos ${dias} dias.`,
    "",
    "```",
    t.id,
    "```",
    "",
    `Falhou em **${t.falhas}** de ${t.execucoes} execuções no período.`,
    "",
    "| Commit | Branch | Falhou | Passou |",
    "| --- | --- | --- | --- |",
    ...linhas,
    "",
    "### Como resolver",
    "",
    "- Ache a causa: dependência de horário ou fuso, ordem dos testes, estado compartilhado entre testes, rede ou serviço externo, espera fixa (`sleep`) em vez de esperar a condição.",
    "- Rode o teste várias vezes seguidas localmente para reproduzir a falha antes e confirmar a correção depois.",
    "- Não pule o teste nem aumente a repetição automática (retry) para esconder a falha.",
    "- Feche esta issue no PR da correção. Se voltar a acontecer, ela é reaberta sozinha.",
    "",
    "_Aberta pelo workflow `testes-instaveis`, instalado pela skill testes._",
  ].join("\n");
}

// ---------------------------------------------------------------------------------------------
// GitHub

function clienteGitHub() {
  const api = process.env.GITHUB_API_URL || "https://api.github.com";
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Defina GITHUB_TOKEN.");
  const cab = { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" };
  const chamar = async (caminho, { metodo = "GET", corpo, aceitar = [] } = {}) => {
    const r = await fetch(caminho.startsWith("http") ? caminho : api + caminho, {
      method: metodo, headers: corpo ? { ...cab, "content-type": "application/json" } : cab,
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    if (!r.ok && !aceitar.includes(r.status)) throw new Error(`${metodo} ${caminho}: ${r.status} ${await r.text()}`);
    return r.status === 204 || aceitar.includes(r.status) ? null : r.json();
  };
  // O link de download redireciona para um armazenamento que não aceita o token: segue sem ele.
  const baixar = async (url) => {
    const r = await fetch(url, { headers: cab, redirect: "manual" });
    const destino = r.headers.get("location");
    const final = destino ? await fetch(destino) : r;
    if (!final.ok) throw new Error(`download ${url}: ${final.status}`);
    return Buffer.from(await final.arrayBuffer());
  };
  return { chamar, baixar };
}

// Lê o primeiro arquivo .json de um zip (os artefatos do Actions chegam zipados).
export function jsonDoZip(zip) {
  let fim = zip.length - 22;
  while (fim >= 0 && zip.readUInt32LE(fim) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error("zip inválido");
  let p = zip.readUInt32LE(fim + 16);
  const total = zip.readUInt16LE(fim + 10);
  for (let i = 0; i < total; i++) {
    const metodo = zip.readUInt16LE(p + 10), tamanho = zip.readUInt32LE(p + 20);
    const nLen = zip.readUInt16LE(p + 28), xLen = zip.readUInt16LE(p + 30), cLen = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const nome = zip.toString("utf8", p + 46, p + 46 + nLen);
    p += 46 + nLen + xLen + cLen;
    if (!nome.endsWith(".json")) continue;
    const inicio = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const dados = zip.subarray(inicio, inicio + tamanho);
    return JSON.parse((metodo === 8 ? inflateRawSync(dados) : dados).toString("utf8"));
  }
  return null;
}

async function resultadosDoGitHub(gh, repo, desde) {
  const resultados = [];
  for (let pagina = 1; ; pagina++) {
    const { artifacts } = await gh.chamar(`/repos/${repo}/actions/artifacts?per_page=100&page=${pagina}`);
    for (const a of artifacts) {
      if (a.expired || !a.name.startsWith(PREFIXO_ARTEFATO) || new Date(a.created_at) < desde) continue;
      try { resultados.push(jsonDoZip(await gh.baixar(a.archive_download_url))); }
      catch (e) { console.log(`::warning::Não li o artefato ${a.id}: ${e.message}`); }
    }
    // A lista vem do mais novo para o mais antigo.
    if (artifacts.length < 100 || new Date(artifacts.at(-1).created_at) < desde) break;
  }
  return resultados;
}

async function issuesExistentes(gh, repo, label) {
  const porMarca = new Map();
  for (let pagina = 1; ; pagina++) {
    const lote = await gh.chamar(`/repos/${repo}/issues?labels=${encodeURIComponent(label)}&state=all&per_page=100&page=${pagina}`);
    for (const i of lote) {
      const m = i.body?.match(/<!-- teste-instavel: (\w+) -->/);
      if (m && !i.pull_request && !porMarca.has(m[1])) porMarca.set(m[1], i);
    }
    if (lote.length < 100) break;
  }
  return porMarca;
}

async function detectar({ dias, minimo, label, simular, historico }) {
  const repo = process.env.GITHUB_REPOSITORY;
  const servidor = process.env.GITHUB_SERVER_URL || "https://github.com";
  const desde = new Date(Date.now() - dias * 86400e3);
  const gh = historico && simular ? null : clienteGitHub();

  const resultados = historico
    ? readdirSync(historico).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(readFileSync(join(historico, f), "utf8")))
        .filter((r) => !r.criado_em || new Date(r.criado_em) >= desde)
    : await resultadosDoGitHub(gh, repo, desde);
  const instaveis = acharInstaveis(resultados);
  const alvo = instaveis.filter((t) => t.episodios.length >= minimo);
  console.log(`${resultados.length} execuções lidas em ${dias} dias; ${instaveis.length} testes oscilaram, ${alvo.length} com ${minimo} episódios ou mais.`);

  const feito = [];
  const existentes = gh ? await issuesExistentes(gh, repo, label) : new Map();
  if (gh && alvo.length && !simular)
    await gh.chamar(`/repos/${repo}/labels`, { metodo: "POST", aceitar: [422],
      corpo: { name: label, color: "FBCA04", description: "Teste que falha e passa sem mudança no código" } });

  for (const t of alvo) {
    const corpo = corpoDaIssue(t, { dias, servidor, repo });
    const titulo = `Teste instável: ${t.id}`.slice(0, 250);
    const issue = existentes.get(marca(t.id));
    const antes = Number(issue?.body?.match(/<!-- episodios: (\d+) -->/)?.[1] ?? 0);
    const aviso = `Falhou e passou sem mudança no código de novo: agora são ${t.episodios.length} commits nos últimos ${dias} dias (${t.falhas} falhas).`;
    let acao;
    if (!issue) acao = "aberta";
    else if (issue.state === "closed") acao = new Date(t.ultimo) > new Date(issue.closed_at) ? "reaberta" : "fechada, sem episódio novo";
    else acao = t.episodios.length > antes ? "atualizada" : "sem novidade";
    feito.push({ t, acao, numero: issue?.number });
    if (simular || !gh) continue;
    if (acao === "aberta") {
      const nova = await gh.chamar(`/repos/${repo}/issues`, { metodo: "POST", corpo: { title: titulo, body: corpo, labels: [label] } });
      feito.at(-1).numero = nova.number;
    } else if (acao === "reaberta" || acao === "atualizada") {
      await gh.chamar(`/repos/${repo}/issues/${issue.number}`, { metodo: "PATCH", corpo: { body: corpo, state: "open" } });
      await gh.chamar(`/repos/${repo}/issues/${issue.number}/comments`, { metodo: "POST", corpo: { body: aviso } });
    }
  }

  const resumo = [
    "### Testes instáveis", "",
    `${resultados.length} execuções lidas nos últimos ${dias} dias. Issue a partir de ${minimo} commits com falha e acerto.`, "",
    ...(instaveis.length
      ? ["| Teste | Commits | Falhas | Issue |", "| --- | --- | --- | --- |",
          ...instaveis.map((t) => {
            const f = feito.find((x) => x.t === t);
            return `| \`${t.id.replace(/\|/g, "\\|")}\` | ${t.episodios.length} | ${t.falhas}/${t.execucoes} | ${f ? `${f.numero ? `#${f.numero} ` : ""}${f.acao}${simular ? " (simulado)" : ""}` : "abaixo do mínimo"} |`;
          })]
      : ["Nenhum teste oscilou no período."]),
  ].join("\n");
  console.log(resumo);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, resumo + "\n");
  return feito;
}

// ---------------------------------------------------------------------------------------------

async function main() {
  const { positionals: [comando, ...resto], values: v } = parseArgs({
    allowPositionals: true,
    options: {
      saida: { type: "string", default: "reports/testes-resultado.json" },
      dias: { type: "string", default: process.env.INSTAVEIS_DIAS || "14" },
      minimo: { type: "string", default: process.env.INSTAVEIS_MINIMO || "2" },
      label: { type: "string", default: "teste-instavel" },
      historico: { type: "string" }, simular: { type: "boolean" },
    },
  });
  if (comando === "resumir") return resumir(resto, v.saida);
  if (comando === "detectar")
    return detectar({ dias: Number(v.dias), minimo: Number(v.minimo), label: v.label, simular: v.simular, historico: v.historico });
  console.error("Uso: testes-instaveis.mjs resumir <junit.xml...> | detectar [--dias 14] [--minimo 2] [--simular] [--historico pasta]");
  process.exitCode = 2;
}

if (process.argv[1]?.endsWith("testes-instaveis.mjs"))
  main().catch((e) => { console.error(`::error::${e.message}`); process.exitCode = 1; });
