// spec.mjs · lê, valida e arquiva specs no formato do OpenSpec, sem depender da CLI dele.
//
//   node spec.mjs validar  openspec/changes/<nome>     erros e avisos; sai com 1 se houver erro
//   node spec.mjs cenarios openspec/changes/<nome>     o contrato em JSON, um item por cenário
//   node spec.mjs arquivar <nome>                      depois do merge: aplica a mudança nas specs vivas
//   PR_BODY="..." node spec.mjs campo                  lê o campo "Spec:" do PR (usado no quality gate)
//
// Formato conferido com o OpenSpec 2.4 (npm @fission-ai/openspec, MIT) em 23/12/2026.
// Instalado pela Forja (o mesmo arquivo vai na skill spec e no quality gate).
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const RAIZ = 'openspec';
const ler = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const semComentario = (t) => t.replace(/<!--[\s\S]*?-->/g, '');
const chave = (nome) => nome.trim().replace(/\s+/g, ' ').toLowerCase();

function arquivosDeSpec(base) {
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? arquivosDeSpec(join(base, d.name)) : d.name === 'spec.md' ? [join(base, d.name)] : []).sort();
}

/** Divide o texto pelos títulos de um nível, ignorando os que estão em bloco de código. */
function secoes(texto, nivel) {
  const marca = `${'#'.repeat(nivel)} `;
  const partes = [];
  let atual = { titulo: null, linhas: [] }, codigo = false;
  for (const linha of texto.split('\n')) {
    if (/^\s*(```|~~~)/.test(linha)) codigo = !codigo;
    if (!codigo && linha.startsWith(marca)) { partes.push(atual); atual = { titulo: linha.slice(marca.length).trim(), linhas: [] }; }
    else atual.linhas.push(linha);
  }
  partes.push(atual);
  return partes.map((p) => ({ titulo: p.titulo, corpo: p.linhas.join('\n') }));
}

function requisitos(corpo) {
  return secoes(corpo, 3).filter((s) => /^Requirement:/i.test(s.titulo ?? '')).map((s) => {
    const [cabeca, ...resto] = secoes(s.corpo, 4);
    return {
      nome: s.titulo.replace(/^Requirement:\s*/i, ''), descricao: cabeca.corpo.trim(),
      bruto: `### ${s.titulo}\n${s.corpo.trimEnd()}\n`,
      cenarios: resto.filter((c) => /^Scenario:/i.test(c.titulo)).map((c) => ({ nome: c.titulo.replace(/^Scenario:\s*/i, ''), passos: c.corpo.trim() })),
    };
  });
}

export function lerDelta(texto) {
  const d = { purpose: '', ADDED: [], MODIFIED: [], REMOVED: [], RENAMED: [] };
  for (const s of secoes(semComentario(texto), 2)) {
    const tipo = s.titulo?.match(/^(ADDED|MODIFIED|REMOVED|RENAMED) Requirements$/i)?.[1].toUpperCase();
    if (s.titulo === 'Purpose') d.purpose = s.corpo.trim();
    else if (tipo === 'RENAMED') {
      const de = [...s.corpo.matchAll(/FROM:\s*`?(?:### )?Requirement:\s*([^`\n]+)`?/gi)].map((m) => m[1].trim());
      const para = [...s.corpo.matchAll(/TO:\s*`?(?:### )?Requirement:\s*([^`\n]+)`?/gi)].map((m) => m[1].trim());
      d.RENAMED = de.map((x, i) => ({ de: x, para: para[i] ?? '' }));
    } else if (tipo) d[tipo] = requisitos(s.corpo);
  }
  return d;
}

export function validar(pasta) {
  const erros = [], avisos = [];
  const proposta = join(pasta, 'proposal.md');
  if (!existsSync(proposta)) return { erros: [`falta ${proposta}`], avisos };
  const texto = semComentario(ler(proposta));
  for (const s of ['Why', 'What Changes'])
    if (!secoes(texto, 2).some((x) => x.titulo === s && x.corpo.trim())) erros.push(`proposal.md: falta a seção "## ${s}" preenchida`);
  if (!/fora de escopo|não objetivos/i.test(texto)) avisos.push('proposal.md: diga o que fica fora de escopo (sem isso a IA faz coisa a mais)');

  const tarefas = join(pasta, 'tasks.md');
  if (!existsSync(tarefas) || !/^\s*- \[[ x]\] /im.test(ler(tarefas))) erros.push('tasks.md: falta a lista de tarefas ("- [ ] 1.1 ...")');
  if (!existsSync(join(pasta, 'design.md'))) avisos.push('sem design.md: tudo bem se a mudança for simples');

  const meta = join(pasta, '.openspec.yaml');
  const semSpecs = existsSync(meta) && /^skip_specs:\s*true\s*$/m.test(ler(meta));
  const arqs = arquivosDeSpec(join(pasta, 'specs'));
  if (!arqs.length && !semSpecs) erros.push('specs/: nenhum spec.md (se o comportamento não muda, ponha "skip_specs: true" no .openspec.yaml)');
  if (arqs.length && cenarios(pasta).length === 1) erros.push('specs/: um cenário só não é contrato; ponha o caminho feliz e pelo menos uma borda');
  for (const a of arqs) {
    const onde = relative(pasta, a), d = lerDelta(ler(a));
    const viva = join(RAIZ, 'specs', relative(join(pasta, 'specs'), a));
    const atuais = existsSync(viva) ? new Set(requisitos(semComentario(ler(viva))).map((r) => chave(r.nome))) : new Set();
    if (!d.ADDED.length && !d.MODIFIED.length && !d.REMOVED.length && !d.RENAMED.length)
      erros.push(`${onde}: nenhum requisito em "## ADDED|MODIFIED|REMOVED|RENAMED Requirements"`);
    if (!existsSync(viva) && d.purpose.length < 50) avisos.push(`${onde}: capacidade nova pede "## Purpose" com 50 caracteres ou mais`);
    const vistos = new Set();
    for (const r of [...d.ADDED, ...d.MODIFIED]) {
      if (vistos.has(chave(r.nome))) erros.push(`${onde}: requisito repetido "${r.nome}"`);
      vistos.add(chave(r.nome));
      if (!/\b(SHALL|MUST)\b/.test(r.descricao)) erros.push(`${onde}: "${r.nome}" precisa de MUST ou SHALL na descrição (ex.: "O sistema DEVE (MUST) ...")`);
      if (!r.cenarios.length) erros.push(`${onde}: "${r.nome}" não tem cenário ("#### Scenario: ...")`);
      for (const c of r.cenarios)
        if (!/\*\*(WHEN|GIVEN)\*\*/.test(c.passos) || !/\*\*THEN\*\*/.test(c.passos)) erros.push(`${onde}: o cenário "${c.nome}" precisa de **WHEN** e **THEN**`);
      if (r.cenarios.length === 1) avisos.push(`${onde}: "${r.nome}" só tem um cenário; faltou uma borda (vazio, limite, erro, sem permissão)?`);
    }
    for (const r of d.ADDED) if (atuais.has(chave(r.nome))) erros.push(`${onde}: "${r.nome}" já existe na spec viva; use MODIFIED`);
    for (const r of [...d.MODIFIED, ...d.REMOVED]) if (!atuais.has(chave(r.nome)) && !d.RENAMED.some((x) => chave(x.para) === chave(r.nome)))
      erros.push(`${onde}: "${r.nome}" não existe em ${viva}`);
  }
  return { erros, avisos };
}

export function cenarios(pasta) {
  return arquivosDeSpec(join(pasta, 'specs')).flatMap((a) => {
    const d = lerDelta(ler(a)), capacidade = dirname(relative(join(pasta, 'specs'), a)).replaceAll('\\', '/');
    return [...d.ADDED, ...d.MODIFIED].flatMap((r) => r.cenarios.map((c) => ({ capacidade, requisito: r.nome, cenario: c.nome, passos: c.passos })));
  });
}

export function arquivar(nome, hoje = new Date().toISOString().slice(0, 10)) {
  const pasta = join(RAIZ, 'changes', nome), destino = join(RAIZ, 'changes', 'archive', `${hoje}-${nome}`);
  if (existsSync(destino)) throw new Error(`${destino} já existe`);
  const { erros } = validar(pasta);
  if (erros.length) throw new Error(`a spec tem erros:\n- ${erros.join('\n- ')}`);
  if (/^\s*- \[ \] /m.test(ler(join(pasta, 'tasks.md')))) throw new Error('há tarefa sem marcar em tasks.md');
  const escrever = [];
  for (const a of arquivosDeSpec(join(pasta, 'specs'))) {
    const rel = relative(join(pasta, 'specs'), a), viva = join(RAIZ, 'specs', rel), d = lerDelta(ler(a));
    let cabeca = `# ${dirname(rel).replaceAll('\\', '/')} Specification\n\n## Purpose\n\n${d.purpose || 'TBD'}\n\n## Requirements\n`, lista = [];
    if (existsSync(viva)) {
      const t = ler(viva), i = t.search(/^## Requirements\s*$/m);
      if (i < 0) throw new Error(`${viva} não tem "## Requirements"`);
      cabeca = `${t.slice(0, i)}## Requirements\n`; lista = requisitos(t.slice(i));
    }
    for (const { de, para } of d.RENAMED) {
      const r = lista.find((x) => chave(x.nome) === chave(de));
      if (!r || !para) throw new Error(`${rel}: não achei "${de}" para renomear`);
      r.bruto = r.bruto.replace(/^### .*$/m, () => `### Requirement: ${para}`); r.nome = para;
    }
    lista = lista.filter((x) => !d.REMOVED.some((r) => chave(r.nome) === chave(x.nome)));
    lista = lista.map((x) => d.MODIFIED.find((r) => chave(r.nome) === chave(x.nome)) ?? x).concat(d.ADDED);
    escrever.push([viva, `${cabeca}\n${lista.map((r) => r.bruto).join('\n')}`]);
  }
  for (const [viva, t] of escrever) { mkdirSync(dirname(viva), { recursive: true }); writeFileSync(viva, t); }
  mkdirSync(dirname(destino), { recursive: true });
  renameSync(pasta, destino);
  return { destino, specs: escrever.map(([v]) => v) };
}

/** Campo "Spec:" do PR → { status: ok | na | ausente | invalido, pasta, motivo } */
export function campo(corpo, nomeDoCampo = 'Spec:') {
  for (const linha of semComentario(String(corpo ?? '')).split(/\r?\n/)) {
    const limpa = linha.trim().replace(/^[-*>\s]+/, '');
    if (!limpa.toLowerCase().startsWith(nomeDoCampo.toLowerCase())) continue;
    const valor = limpa.slice(nomeDoCampo.length).trim().replace(/^`|`$/g, '');
    if (!valor) break;
    if (['n/a', 'na', 'nenhum', '-'].includes(valor.toLowerCase())) return { status: 'na', pasta: '', motivo: '' };
    const m = valor.match(/(?:^|\/)openspec\/changes\/((?:archive\/)?[\w-][\w.-]*)(?:\/.*)?$/) ?? valor.match(/^([a-z0-9][\w-]*)$/i);
    const pasta = m ? `${RAIZ}/changes/${m[1]}` : '';
    if (!pasta || !existsSync(pasta)) return { status: 'invalido', pasta: '', motivo: 'a pasta citada não existe (use openspec/changes/<nome>)' };
    return { status: 'ok', pasta, motivo: '' };
  }
  return { status: 'ausente', pasta: '', motivo: '' };
}

function principal([acao, alvo]) {
  if (acao === 'campo') {
    const arq = 'quality/gate.config.json';
    const cfg = existsSync(arq) ? JSON.parse(readFileSync(arq, 'utf8')).spec ?? {} : {};
    const r = campo(process.env.PR_BODY, cfg.campo);
    let { motivo } = r;
    if (r.status === 'ausente' && cfg.exigirCampo === true && process.env.PR_DE_ROBO !== 'true') motivo = `a descrição do PR precisa do campo "${cfg.campo ?? 'Spec:'}" (openspec/changes/<nome> ou n/a)`;
    if (r.status === 'ok') motivo = validar(r.pasta).erros.join('; ');
    console.log(`status=${r.status}\npasta=${r.pasta}\nfalhar=${Boolean(motivo)}`);
    if (motivo) console.error(`::error::Spec: ${motivo.replace(/[\r\n]+/g, ' ')}`);
    return;
  }
  if (acao === 'validar' && alvo) {
    const { erros, avisos } = validar(alvo);
    for (const e of erros) console.log(`✗ ${e}`);
    for (const a of avisos) console.log(`⚠ ${a}`);
    if (!erros.length) console.log(`✓ ${alvo}: ${cenarios(alvo).length} cenário(s) no contrato`);
    process.exitCode = erros.length ? 1 : 0;
    return;
  }
  if (acao === 'cenarios' && alvo) return console.log(JSON.stringify(cenarios(alvo), null, 2));
  if (acao === 'arquivar' && alvo) {
    const r = arquivar(alvo.replace(/\/$/, '').split('/').pop());
    return console.log(`Arquivada em ${r.destino}\nSpecs vivas atualizadas: ${r.specs.join(', ') || 'nenhuma'}`);
  }
  console.error('uso: spec.mjs validar|cenarios <pasta> · arquivar <nome> · campo'); process.exitCode = 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { principal(process.argv.slice(2)); } catch (e) { console.error(`ERRO: ${e.message}`); process.exitCode = 1; }
}
