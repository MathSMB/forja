#!/usr/bin/env node
// Junta os fatos de um projeto já desenvolvido, para a skill analise. Só o preparar grava alguma coisa.
//   fatos                    histórico do git, testes, uso da Forja e, com gh, PRs, issues e CI
//   preparar [--blocos 5]    instala a Forja numa cópia à parte, em branch própria, para virar PR (--aqui: nesta branch)
//   sessoes [arquivo...]     conversas do Claude Code: as deste computador, ou arquivos .jsonl / list_events
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CASO, CODIGO, FORA, IA, PULADO, TESTE } from '../../registrar-aprendizado/scripts/diario.mjs';

const rodar = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 << 20, timeout: 60_000 }).trim();
const tentar = (f, senao = '') => { try { return f(); } catch { return senao; } };
const minutos = (a, b) => Math.round((new Date(b) - new Date(a)) / 60000);
const mediana = (l) => (l.length ? [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] : null);
const dura = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`);

// ---------- fatos ----------

// Trabalho seguido: commits com menos de 1 hora entre um e outro.
export function periodos(datas) {
  const l = [];
  for (const d of [...datas].sort((a, b) => new Date(a) - new Date(b))) {
    const u = l.at(-1);
    if (u && minutos(u.fim, d) < 60) { u.fim = d; u.commits++; } else l.push({ inicio: d, fim: d, commits: 1 });
  }
  return l;
}

export function fatosDoGit(raiz) {
  const git = (...a) => rodar('git', ['-c', 'core.quotepath=off', ...a], raiz);
  const commits = git('log', '--no-merges', '--format=%aI%x1f%s%x1f%an <%ae> %(trailers:key=Co-authored-by,separator=%x20)%x1e')
    .split('\x1e').map((c) => c.trim()).filter(Boolean).map((c) => { const [data, titulo, autor] = c.split('\x1f'); return { data, titulo, autor }; });
  const arquivos = git('ls-files').split('\n').filter((f) => f && !FORA.test(f) && CODIGO.test(f) && existsSync(join(raiz, f)));
  let linhas = 0, longas = 0, casos = 0, pulados = 0, deTeste = 0;
  const tamanhos = [];
  for (const f of arquivos) {
    const texto = readFileSync(join(raiz, f), 'utf8'), l = texto.split('\n');
    if (TESTE.test(f)) { deTeste++; casos += texto.match(CASO)?.length ?? 0; pulados += texto.match(PULADO)?.length ?? 0; }
    linhas += l.length; longas += l.filter((x) => x.length > 160).length;
    tamanhos.push([l.length, f]);
  }
  const existe = (...ps) => ps.filter((p) => existsSync(join(raiz, p)));
  const pastas = (p) => tentar(() => readdirSync(join(raiz, p), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name), []);
  const specs = new Set(tentar(() => git('log', '--no-renames', '--diff-filter=A', '--name-only', '--format=', '--', 'openspec/changes'))
    .split('\n').map((n) => n.split('/')[2]).filter((n) => n && n !== 'archive'));
  const tipos = {};
  for (const c of commits) { const t = c.titulo.match(/^(\w+)(\([^)]*\))?!?:/)?.[1] ?? 'fora do padrão'; tipos[t] = (tipos[t] ?? 0) + 1; }
  return {
    raso: git('rev-parse', '--is-shallow-repository') === 'true',
    commits: commits.length, comIa: commits.filter((c) => IA.test(c.autor)).length, tipos,
    periodos: periodos(commits.map((c) => c.data)),
    codigo: { arquivos: arquivos.length, linhas, longas, maiores: tamanhos.sort((a, b) => b[0] - a[0]).slice(0, 3) },
    testes: { arquivos: deTeste, casos, pulados },
    lint: git('ls-files').split('\n').filter((f) => /(^|\/)(biome\.jsonc?|\.?eslint(rc)?[\w.]*|\.prettierrc[\w.]*|\.oxlintrc\.json|ruff\.toml|checkstyle\.xml|\.golangci\.ya?ml)$/.test(f) && !FORA.test(f)).slice(0, 4),
    workflows: tentar(() => readdirSync(join(raiz, '.github/workflows')), []),
    forja: {
      skills: [...new Set(['.claude/skills', '.agents/skills'].flatMap(pastas))],
      rastros: existe('docs/prd', 'docs/rfc', 'docs/adr', 'docs/decisoes.md', 'docs/design-system.md', 'quality/gate.config.json', 'docs/forja/diario.md'),
      specs: specs.size,
    },
  };
}

function fatosDoGithub(raiz) {
  const nome = tentar(() => rodar('git', ['remote', 'get-url', 'origin'], raiz)).match(/github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?$/)?.[1];
  if (!nome) return { erro: 'sem remoto no GitHub' };
  const api = (c) => JSON.parse(rodar('gh', ['api', `repos/${nome}${c}`], raiz));
  let repo;
  try { repo = api(''); } catch { return { erro: `não consegui ler ${nome} com o gh` }; }
  const prs = tentar(() => api('/pulls?state=closed&per_page=100'), []).filter((p) => p.merged_at);
  const amostra = prs.filter((p) => p.user?.type !== 'Bot').slice(0, 15);
  const issues = tentar(() => api('/issues?state=all&per_page=100'), []).filter((i) => !i.pull_request);
  const rodadas = tentar(() => api('/actions/runs?per_page=100').workflow_runs, []);
  return {
    nome, principal: repo.default_branch,
    protegida: tentar(() => api(`/branches/${encodeURIComponent(repo.default_branch)}`).protected, null),
    prs: { mergeados: prs.length, medianaMin: mediana(prs.map((p) => minutos(p.created_at, p.merged_at))), amostra: amostra.length,
      semRevisao: amostra.filter((p) => tentar(() => api(`/pulls/${p.number}/reviews`).length, 1) === 0).length },
    issues: { total: issues.length, abertas: issues.filter((i) => i.state === 'open').map((i) => `#${i.number} ${i.title}`),
      relampago: issues.filter((i) => i.closed_at && minutos(i.created_at, i.closed_at) <= 10).length },
    ci: { rodadas: rodadas.length, falhas: rodadas.filter((r) => r.conclusion === 'failure').length },
  };
}

// Sinal é pergunta para investigar, não veredito.
export function sinais(g, h = {}) {
  const s = [], feat = g.tipos.feat ?? 0;
  if (g.raso) s.push('O clone é raso: o histórico está incompleto. Rode `git fetch --unshallow` antes de concluir.');
  if (!g.forja.skills.length && !g.forja.rastros.length) s.push('Nenhum sinal da Forja no repositório. Ela estava instalada só no computador, ou nem foi carregada?');
  else if (feat > 3 && g.forja.specs === 0) s.push(`Há sinais da Forja e ${feat} commits feat, mas nenhuma spec.`);
  else if (feat > 10 && g.forja.specs * 10 < feat) s.push(`${g.forja.specs} spec(s) para ${feat} commits feat. O processo foi largado no meio?`);
  if (g.codigo.linhas > 500 && g.testes.arquivos === 0) s.push('Não achei nenhum teste.');
  if (g.testes.pulados) s.push(`${g.testes.pulados} teste(s) pulado(s) ou com .only. Por quê?`);
  if (g.codigo.linhas && g.codigo.longas / g.codigo.linhas > 0.05) s.push(`${Math.round((g.codigo.longas / g.codigo.linhas) * 100)}% das linhas passam de 160 caracteres${g.lint.length ? '' : ', e não há lint'}.`);
  else if (g.codigo.linhas > 500 && !g.lint.length) s.push('Não achei configuração de lint.');
  if (!g.workflows.length) s.push('Sem CI.');
  if (h.erro) return s;
  if (g.workflows.length && h.ci?.rodadas === 0) s.push('Há workflow no repositório, mas o CI nunca rodou.');
  if (h.prs?.mergeados > 3 && h.prs.medianaMin <= 10) s.push(`Metade dos PRs entrou em até ${h.prs.medianaMin} min. Alguém revisou?`);
  if (h.prs?.semRevisao) s.push(`${h.prs.semRevisao} de ${h.prs.amostra} PRs olhados entraram sem nenhuma revisão registrada.`);
  if (h.protegida === false) s.push(`A branch padrão (${h.principal}) não tem proteção.`);
  if (h.principal && !['main', 'master', 'trunk', 'develop'].includes(h.principal)) s.push(`A branch padrão é ${h.principal}, que parece branch de trabalho.`);
  if (h.issues?.relampago > 3) s.push(`${h.issues.relampago} issues foram abertas e fechadas em até 10 min. Eram o plano, ou nasceram para preencher o tempo?`);
  if (h.issues?.abertas.length) s.push(`${h.issues.abertas.length} issue(s) aberta(s). Alguma delas é o que mais importa para o objetivo?`);
  return s;
}

function mostrarFatos(raiz) {
  const g = fatosDoGit(raiz), h = fatosDoGithub(raiz);
  const l = ['# Fatos', '', '## Histórico',
    `- ${g.commits} commits (sem merges), ${g.comIa} com IA como autora ou coautora`,
    `- Por tipo: ${Object.entries(g.tipos).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${t} ${n}`).join(', ')}`,
    `- Períodos seguidos de trabalho: ${g.periodos.length}. Os maiores:`,
    ...[...g.periodos].sort((a, b) => b.commits - a.commits).slice(0, 5).map((p) => `  - ${p.inicio.slice(0, 16)}: ${dura(minutos(p.inicio, p.fim))}, ${p.commits} commits`),
    '', '## Código e testes',
    `- ${g.codigo.arquivos} arquivos, ${g.codigo.linhas} linhas, ${g.codigo.longas} com mais de 160 caracteres`,
    `- Maiores: ${g.codigo.maiores.map(([n, f]) => `${f} (${n})`).join(', ') || '-'}`,
    `- ${g.testes.arquivos} arquivos de teste, ${g.testes.casos} casos reconhecidos, ${g.testes.pulados} pulados`,
    `- Lint: ${g.lint.join(', ') || 'não achei'} · CI: ${g.workflows.join(', ') || 'não tem'}`,
    '', '## Forja',
    `- Skills no repositório: ${g.forja.skills.join(', ') || 'nenhuma'}`,
    `- Rastros de uso: ${g.forja.rastros.join(', ') || 'nenhum'} · specs escritas: ${g.forja.specs}`,
    '', '## GitHub'];
  if (h.erro) l.push(`- Não li: ${h.erro}.`);
  else l.push(`- PRs com merge: ${h.prs.mergeados}${h.prs.mergeados ? `, mediana de ${h.prs.medianaMin} min entre abrir e entrar` : ''}`,
    `- Issues: ${h.issues.total}, ${h.issues.abertas.length} abertas${h.issues.abertas.length ? `: ${h.issues.abertas.slice(0, 10).join('; ')}` : ''}`,
    `- CI: ${h.ci.falhas} falhas em ${h.ci.rodadas} rodadas (até as últimas 100)`);
  const s = sinais(g, h);
  l.push('', '## Sinais para investigar (perguntas, não conclusões)', ...(s.length ? s.map((x) => `- ${x}`) : ['- Nenhum.']));
  return l.join('\n');
}

// ---------- sessoes ----------

const texto = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => b?.text ?? texto(b?.content ?? '')).join(' ') : '');

// Aceita o .jsonl do Claude Code e a resposta salva da ferramenta list_events (sessão na nuvem).
export function lerEventos(conteudo) {
  const eventos = [];
  const i = conteudo.indexOf('{"ccr"');
  if (i >= 0) {
    // O JSON pode vir entre marcas de texto: corta na última chave.
    const { ccr } = JSON.parse(conteudo.slice(i, conteudo.lastIndexOf('}') + 1));
    for (const e of ccr.data ?? []) for (const [k, v] of Object.entries(e)) {
      if (k === 'created_at' || !v || typeof v !== 'object') continue;
      const m = v.internal_anthropic_catchall ?? v;
      eventos.push({ id: v.uuid ?? m.uuid, data: e.created_at, papel: m.message?.role ?? k, conteudo: m.message?.content });
    }
  } else for (const linha of conteudo.split('\n')) {
    const e = tentar(() => JSON.parse(linha), null);
    if (e?.message && !e.isSidechain) eventos.push({ id: e.uuid, data: e.timestamp, papel: e.message.role ?? e.type, conteudo: e.message.content });
  }
  return eventos.filter((e) => e.data && e.conteudo);
}

const RODA_TESTE = /\b(vitest|jest|playwright test|pytest|mvn|gradlew?|(?:npm|pnpm|yarn|bun)( run)? (test|e2e)|node --test|go test|cargo test)\b/;
const FALHOU = /\b[1-9]\d* (failed|failing)\b|^\s*FAIL\b|^not ok|Failed Tests|# fail [1-9]/m;
const MERGE = /\bgh\s+pr\s+merge\b|\/pulls?\/[^\s"']+\/merge\b/;

export function resumirSessao(eventos) {
  const unicos = [...new Map(eventos.map((e, n) => [e.id ?? n, e])).values()].sort((a, b) => a.data.localeCompare(b.data));
  const r = { inicio: unicos[0]?.data, fim: unicos.at(-1)?.data, pedidos: [], skills: {}, testes: 0, falhas: 0, merges: 0, mergeArriscado: [], resumosDeContexto: 0, falas: [] };
  const chamadas = new Map();
  for (const e of unicos) {
    const blocos = typeof e.conteudo === 'string' ? [{ type: 'text', text: e.conteudo }] : e.conteudo;
    for (const b of blocos) {
      if (b.type === 'text') {
        const t = b.text.trim();
        if (/^This session is being continued/.test(t)) r.resumosDeContexto++;
        else if (e.papel === 'user' && t && !/^(<|\[Image|Base directory for this skill|Caveat:)/.test(t)) r.pedidos.push({ data: e.data, texto: t });
        else if (e.papel === 'assistant' && t) r.falas.push({ data: e.data, texto: t });
      } else if (b.type === 'tool_use') {
        if (b.name === 'Skill') { const s = b.input?.skill ?? '?'; r.skills[s] = (r.skills[s] ?? 0) + 1; }
        const c = b.name === 'Bash' ? String(b.input?.command ?? '') : '';
        const lida = `${c} ${b.input?.file_path ?? ''}`.match(/skills\/([\w-]+)\/SKILL\.md/)?.[1];
        if (lida) r.skills[`${lida} (lida)`] = (r.skills[`${lida} (lida)`] ?? 0) + 1;
        if (RODA_TESTE.test(c)) { r.testes++; chamadas.set(b.id, true); }
        if (MERGE.test(c)) {
          r.merges++;
          // "teste | tail && merge": o tail esconde a falha, e o merge acontece com teste vermelho.
          if (/\|\s*(tail|head|grep|tee)\b[^\n;]*&&[\s\S]*(merge)/.test(c) && !/pipefail/.test(c)) r.mergeArriscado.push(e.data);
        }
      } else if (b.type === 'tool_result' && chamadas.has(b.tool_use_id) && (b.is_error || FALHOU.test(texto(b.content)))) r.falhas++;
    }
  }
  return r;
}

function mostrarSessao(nome, r) {
  const curto = (t, n) => t.replace(/\s+/g, ' ').slice(0, n);
  return [`## ${nome}`, `- ${r.inicio?.slice(0, 16)} a ${r.fim?.slice(0, 16)} (${dura(minutos(r.inicio, r.fim))}, contando pausas)`,
    `- Skills chamadas: ${Object.entries(r.skills).map(([s, n]) => `${s} ${n}x`).join(', ') || 'nenhuma'}`,
    `- Rodadas de teste vistas: ${r.testes}, ${r.falhas} com falha · merges vistos no terminal: ${r.merges} · contexto resumido: ${r.resumosDeContexto}x`,
    ...(r.mergeArriscado.length ? [`- ⚠️ Teste e merge no mesmo comando, com a falha escondida por um pipe: ${r.mergeArriscado.map((d) => d.slice(0, 16)).join(', ')}`] : []),
    '- Pedidos:', ...r.pedidos.slice(0, 20).map((p) => `  - ${p.data.slice(5, 16)} ${curto(p.texto, 300)}`),
    '- O que a IA foi dizendo:', ...r.falas.slice(-60).map((f) => `  - ${f.data.slice(5, 16)} ${curto(f.texto, 220)}`)].join('\n');
}

function mostrarSessoes(raiz, arquivos) {
  if (arquivos.length) {
    // Páginas da mesma sessão na nuvem vêm em vários arquivos: junta tudo.
    const eventos = arquivos.flatMap((a) => lerEventos(readFileSync(a, 'utf8')));
    return eventos.length ? mostrarSessao(`${arquivos.length} arquivo(s)`, resumirSessao(eventos)) : 'Não achei eventos nesses arquivos.';
  }
  const pasta = join(homedir(), '.claude/projects', raiz.replace(/[^a-zA-Z0-9]/g, '-'));
  const locais = tentar(() => readdirSync(pasta).filter((f) => f.endsWith('.jsonl')).map((f) => join(pasta, f)), [])
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs).slice(0, 5);
  if (!locais.length) return `Não achei conversas deste projeto neste computador (${pasta}).`;
  return locais.map((f) => [f, lerEventos(readFileSync(f, 'utf8'))]).filter(([, e]) => e.length).map(([f, e]) => mostrarSessao(f.split(/[\\/]/).at(-1), resumirSessao(e))).join('\n\n');
}

// ---------- preparar ----------

// Numa cópia à parte (git worktree), saindo da principal: não encosta no que está aberto no projeto.
export function preparar(raiz, args) {
  const git = (...a) => rodar('git', a, raiz);
  const blocos = args.includes('--blocos') ? args[args.indexOf('--blocos') + 1] : '5';
  if (!/^[\w,]+$/.test(blocos ?? '')) throw new Error('--blocos aceita números ou nomes, separados por vírgula.');
  if (existsSync(join(raiz, 'quality/gate.config.json')))
    throw new Error(`Este projeto tem o quality gate, que protege .claude/ e CLAUDE.md. Quem roda é o usuário: npx github:MathSMB/forja init --blocos ${blocos}`);
  let pasta = raiz, branch = tentar(() => git('branch', '--show-current'));
  const base = ['origin/HEAD', 'origin/main', 'origin/master', 'main', 'master', 'HEAD'].find((b) => tentar(() => git('rev-parse', '--verify', '-q', `${b}^{commit}`)));
  if (!base) throw new Error('O repositório ainda não tem commit.');
  if (args.includes('--aqui')) {
    if (!branch || ['main', 'master'].includes(branch)) throw new Error('--aqui não vale na principal. Vá para uma branch de trabalho.');
    if (git('status', '--porcelain')) throw new Error('Há mudança sem commit nesta branch. Rode sem --aqui, para usar uma cópia à parte.');
  } else {
    tentar(() => git('fetch', '-q', 'origin'));
    branch = 'chore/forja';
    if (tentar(() => git('ls-remote', '--heads', 'origin', branch)) || tentar(() => git('rev-parse', '--verify', '-q', branch))) throw new Error(`A branch ${branch} já existe: há uma instalação começada. Continue nela ou combine com o usuário.`);
    pasta = join(mkdtempSync(join(tmpdir(), 'forja-')), 'projeto');
    git('worktree', 'add', '-q', '--no-track', '-b', branch, pasta, base);
  }
  // A skill pode estar rodando de um clone da Forja; senão, baixa a versão mais nova.
  const local = join(dirname(fileURLToPath(import.meta.url)), '../../../bin/forja.mjs');
  const init = ['init', '--blocos', blocos];
  const r = existsSync(local) ? spawnSync(process.execPath, [local, ...init], { cwd: pasta, encoding: 'utf8' })
    : spawnSync('npx', ['-y', 'github:MathSMB/forja', ...init], { cwd: pasta, encoding: 'utf8', shell: process.platform === 'win32', timeout: 5 * 60_000 });
  if (r.status !== 0) {
    if (pasta !== raiz) { tentar(() => git('worktree', 'remove', '--force', pasta)); tentar(() => git('branch', '-D', branch)); }
    throw new Error(`A instalação falhou e não deixei nada para trás:\n${`${r.stdout ?? ''}${r.stderr ?? ''}${r.error?.message ?? ''}`.trim().split('\n').slice(-8).join('\n')}`);
  }
  const mudou = rodar('git', ['status', '--porcelain'], pasta);
  return { pasta, branch, base, mudou: Boolean(mudou), mantidas: (r.stdout.match(/: mantida /g) ?? []).length };
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [cmd, ...resto] = process.argv.slice(2);
  const raiz = tentar(() => rodar('git', ['rev-parse', '--show-toplevel'], process.cwd()));
  if (!raiz) { console.error('Rode dentro de um repositório git.'); process.exitCode = 2; }
  else if (cmd === 'fatos') console.log(mostrarFatos(raiz));
  else if (cmd === 'sessoes') console.log(mostrarSessoes(raiz, resto));
  else if (cmd === 'preparar') try {
    const p = preparar(raiz, resto);
    console.log(`Pasta: ${p.pasta}\nBranch: ${p.branch}, saindo de ${p.base}\n${p.mudou ? 'A Forja foi instalada. Falta commit, push e PR, a partir dessa pasta.' : 'Este projeto já tinha a mesma versão da Forja: nada mudou.'}${p.mantidas ? `\n${p.mantidas} skill(s) já existiam com conteúdo diferente e ficaram como estavam: diga ao usuário.` : ''}`);
  } catch (e) { console.error(e.message); process.exitCode = 2; }
  else { console.error('Use: analise.mjs fatos | sessoes [arquivo...] | preparar [--blocos 5] [--aqui]'); process.exitCode = 2; }
}
