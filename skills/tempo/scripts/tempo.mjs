#!/usr/bin/env node
// Turno de trabalho longo da IA: plano em blocos, trilho passo a passo e travas. Sem dependências.
//   ligar                       liga os ganchos no projeto (.claude/settings.json)
//   planejar <plano.json>       confere o plano e mostra os blocos para o usuário aprovar
//   comecar                     inicia o relógio; exige aprovação do usuário e ganchos vivos nesta sessão
//   proximo                     diz o próximo passo e a skill que se deve abrir
//   feito [opções]              confere a prova do passo atual e avança
//   estacionar "<motivo>"       larga o item atual e segue para o próximo
//   devolver <id> "<motivo>"    põe de volta na fila um item estacionado ou adiado, uma vez
//   pr [--sem "<motivo>"]       confere o CI do que já foi enviado · ci "<o que falhou>" abre o conserto
//   grave "<título>"            põe um defeito grave na frente · ideia "<texto>" anota sem fazer
//   fechar-bloco · pausar · retomar · encerrar · status
//   gancho                      chamado pelo Claude Code
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CASO, CODIGO, COMMIT, DIARIO, FORA, PULADO, TESTE, anotar, temSkill } from '../../registrar-aprendizado/scripts/diario.mjs';
import { lerRfcs, problemasDasRfcs, semResposta } from '../../registrar-aprendizado/scripts/rfc.mjs';

export const PASTA = 'docs/forja/tempo';
const BLOCO = 120, MAXIMO = 10, FECHAMENTO = 0.2, TENTATIVAS = 3, INSISTENCIA = 15;
const EU = fileURLToPath(import.meta.url);

class ErroDeUso extends Error {}
const falhar = (m) => { throw new ErroDeUso(m); };
const git = (dir, ...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }).trimEnd();
const tentar = (f, senao = '') => { try { return f(); } catch { return senao; } };
const raizDe = (dir) => tentar(() => git(dir, 'rev-parse', '--show-toplevel'), resolve(dir));
const agora = () => Date.now();
const min = (ms) => Math.round(ms / 60000);
const dura = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`);
const comando = (raiz) => { const c = ['.claude', '.agents'].map((p) => `${p}/skills/tempo/scripts/tempo.mjs`).find((x) => existsSync(join(raiz, x))); return `node ${c ?? `"${EU}"`}`; };

// ---------- estado ----------

const caminho = (raiz, id) => join(raiz, PASTA, `${id}.json`);
export const salvar = (raiz, t) => { mkdirSync(join(raiz, PASTA), { recursive: true }); writeFileSync(caminho(raiz, t.id), `${JSON.stringify(t, null, 2)}\n`); };
export function turnoAtual(raiz) {
  const pasta = join(raiz, PASTA);
  if (!existsSync(pasta)) return null;
  const id = readdirSync(pasta).filter((f) => f.endsWith('.json')).sort().at(-1);
  const t = id && tentar(() => JSON.parse(readFileSync(join(pasta, id), 'utf8')), null);
  return t && t.estado !== 'encerrado' ? t : null;
}
const registrar = (t, tipo, texto) => t.eventos.push({ em: new Date().toISOString(), tipo, texto });
const aberto = (raiz) => { const t = turnoAtual(raiz); return t?.estado === 'aberto' ? t : falhar('Não há turno em andamento.'); };
const itensDe = (t) => t.blocos.flatMap((b) => b.itens);
const blocoAtual = (t) => t.blocos.find((b) => !b.fechadoEm);
const itemAtual = (t) => itensDe(t).find((i) => i.estado === 'andando');
const resta = (t) => min(t.fim - agora());

// ---------- escolhas técnicas ----------

function exigirEscolhas(raiz) {
  const rfcs = lerRfcs(raiz), p = problemasDasRfcs(rfcs);
  if (p.length) falhar(`Falta decisão do usuário sobre tecnologia:\n${p.map((x) => `- ${x}`).join('\n')}\nPergunte no chat, com prós, contras e custo (skill rfc, passo 0.6), e escreva a resposta com as palavras dele. O que o projeto já usa pode ser confirmado tudo de uma vez. Nunca preencha por ele.`);
  return rfcs;
}

// ---------- plano ----------

const PASSOS = {
  feature: ['spec', 'teste', 'codigo', 'seguranca', 'commit'],
  correcao: ['teste', 'codigo', 'commit'],
  revisao: ['revisao'],
  ci: ['ci', 'commit'],
};
const NO_PLANO = ['feature', 'correcao', 'revisao'];
const novoItem = (d, i) => ({ id: d.id || d.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || `item-${i}`,
  titulo: d.titulo, tipo: d.tipo ?? 'feature', porque: d.porque ?? '', estado: 'fila', passo: 0, falhas: 0,
  passos: PASSOS[d.tipo ?? 'feature'].flatMap((p) => (p === 'commit' && d.tela ? ['tela', p] : [p])) });
const revisao = (n) => novoItem({ id: `revisao-${n}`, titulo: 'Revisar segurança, volume, uso simultâneo e arquitetura', tipo: 'revisao', porque: 'Defeito grave aparece cedo' });

export function montarPlano(p, rfcs = []) {
  const e = [];
  const texto = (v) => typeof v === 'string' && v.trim();
  if (!(p.horas > 0)) e.push('horas: diga quantas');
  if (p.horas > MAXIMO) e.push(`horas: o máximo é ${MAXIMO}. Planeje ${MAXIMO} e deixe o resto para outro turno`);
  if (!texto(p.objetivo)) e.push('objetivo: uma frase');
  if (!texto(p.testes)) e.push('testes: o comando que roda todos os testes do projeto');
  for (const c of ['naoQuebrar', 'foraDeEscopo', 'dependeDeVoce']) if (!Array.isArray(p[c])) e.push(`${c}: lista (pode ser vazia)`);
  // Sem RFC em vigor, o plano é o único lugar em que o usuário vê a tecnologia antes de aprovar.
  const emVigor = rfcs.filter((r) => r.situacao === 'vigor');
  if (!emVigor.length && !Array.isArray(p.escolhasTecnicas)) e.push('escolhasTecnicas: o projeto não tem RFC em vigor. Liste o que é difícil de trocar, como [{"escolha": "Banco", "opcao": "PostgreSQL", "resposta": "<palavras do usuário>"}], ou [] se o turno não traz nenhuma');
  for (const x of Array.isArray(p.escolhasTecnicas) ? p.escolhasTecnicas : []) if (!texto(x.escolha) || !texto(x.opcao) || semResposta(x.resposta)) e.push(`escolhasTecnicas: "${x.escolha ?? '?'}" precisa de opcao e da resposta do usuário`);
  const max = Math.ceil((p.horas * 60) / BLOCO);
  if (!Array.isArray(p.blocos) || !p.blocos.length) e.push('blocos: pelo menos um');
  else if (p.blocos.length > max) e.push(`blocos: ${p.blocos.length} não cabem em ${p.horas}h (são até ${max}, de 2 horas cada)`);
  for (const [i, b] of (p.blocos ?? []).entries()) {
    if (!texto(b.pronto)) e.push(`bloco ${i + 1}: falta "pronto" (como saber que acabou)`);
    if (!Array.isArray(b.itens) || !b.itens.length) { e.push(`bloco ${i + 1}: sem itens`); continue; }
    for (const it of b.itens) {
      if (!texto(it.titulo)) e.push(`bloco ${i + 1}: item sem titulo`);
      else if (!NO_PLANO.includes(it.tipo ?? 'feature')) e.push(`"${it.titulo}": tipo é feature, correcao ou revisao`);
      else if (it.tipo !== 'revisao' && !texto(it.porque)) e.push(`"${it.titulo}": falta "porque" (como serve ao objetivo)`);
    }
  }
  if (e.length) falhar(`O plano tem problemas:\n${e.map((x) => `- ${x}`).join('\n')}`);
  let rev = 0;
  const blocos = p.blocos.map((b) => {
    const itens = [];
    let feitas = 0;
    for (const [i, d] of b.itens.entries()) {
      if (d.tipo === 'revisao') { itens.push(revisao(++rev)); feitas = 0; continue; }
      itens.push(novoItem(d, i));
      if (++feitas === 3) { itens.push(revisao(++rev)); feitas = 0; }
    }
    // Todo bloco termina revisado.
    if (itens.at(-1).tipo !== 'revisao') itens.push(revisao(++rev));
    return { pronto: b.pronto, itens };
  });
  const ids = blocos.flatMap((b) => b.itens.map((i) => i.id)), repetido = ids.find((x, i) => ids.indexOf(x) !== i);
  if (repetido) falhar(`Dois itens têm o mesmo id: ${repetido}. Dê um "id" diferente a um deles.`);
  const id = new Date().toISOString().slice(0, 16).replace('T', '-').replace(':', '');
  return { id, estado: 'proposto', horas: p.horas, objetivo: p.objetivo, testes: p.testes, naoQuebrar: p.naoQuebrar, foraDeEscopo: p.foraDeEscopo, dependeDeVoce: p.dependeDeVoce,
    escolhas: [...emVigor.flatMap((r) => r.escolhas), ...(p.escolhasTecnicas ?? [])], rascunhos: rfcs.filter((r) => r.situacao === 'rascunho').map((r) => r.nome), blocos, ideias: [], eventos: [], aprovado: null };
}

export function mostrarPlano(t) {
  const escolhas = (t.escolhas ?? []).map((x) => `- ${x.escolha}: ${x.opcao || '-'} · sua resposta: ${x.resposta}${x.de ? ` (${x.de})` : ''}`);
  return [`**Turno de ${dura(t.horas * 60)}, em ${t.blocos.length} bloco(s) de até 2 horas** · objetivo: ${t.objetivo}`, '',
    '| Bloco | O que vou fazer | Pronto quando |', '| --- | --- | --- |',
    ...t.blocos.map((b, i) => `| **${i + 1}** | ${b.itens.map((x) => (x.tipo === 'revisao' ? '_revisão_' : x.titulo)).join('; ')} | ${b.pronto} |`), '',
    `**Não pode quebrar:** ${t.naoQuebrar.join('; ') || '-'}`, `**Fica fora:** ${t.foraDeEscopo.join('; ') || '-'}`, `**Depende de você:** ${t.dependeDeVoce.join('; ') || '-'}`, '',
    ...(escolhas.length ? ['**Escolhas técnicas, com o que está registrado como sua resposta. Confira antes de aprovar:**', ...escolhas] : ['**Escolhas técnicas:** nenhuma difícil de trocar.']),
    ...(t.rascunhos?.length ? [`**RFC ainda não aprovada:** ${t.rascunhos.join(', ')}. Nada dela entra neste turno.`] : [])].join('\n');
}

// ---------- provas ----------

// Os arquivos do próprio turno e o diário mudam o tempo todo: não contam como trabalho solto.
const soltos = (raiz) => git(raiz, 'status', '--porcelain', '--untracked-files=all', '--', '.', `:!${PASTA}`, `:!${DIARIO}`).split('\n').filter(Boolean);
const mudados = (raiz, desde) => [...new Set([...tentar(() => git(raiz, 'diff', '--name-only', desde, 'HEAD')).split('\n'), ...soltos(raiz).map((l) => l.slice(3))])].filter(Boolean);
export function contarTestes(raiz) {
  let casos = 0, pulados = 0;
  for (const f of git(raiz, 'ls-files', '--cached', '--others', '--exclude-standard').split('\n')) {
    if (!f || FORA.test(f) || !CODIGO.test(f) || !TESTE.test(f) || !existsSync(join(raiz, f))) continue;
    const t = readFileSync(join(raiz, f), 'utf8');
    casos += t.match(CASO)?.length ?? 0; pulados += t.match(PULADO)?.length ?? 0;
  }
  return { casos, pulados };
}
// O script roda o comando ele mesmo: não vale o "passou" de ninguém. Com pipefail, "teste | tail" não esconde falha.
function rodar(raiz, cmd) {
  const bash = process.platform !== 'win32' && existsSync('/bin/bash');
  const r = spawnSync(bash ? `set -o pipefail; ${cmd}` : cmd, { cwd: raiz, shell: bash ? '/bin/bash' : true, encoding: 'utf8', timeout: 20 * 60_000, maxBuffer: 256 << 20 });
  const tudo = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim(), ok = r.status === 0;
  // Máquina cheia não é defeito: o comando que não terminou, ou o teste que disse que passou do tempo.
  const esgotou = !ok && (r.error?.code === 'ETIMEDOUT' || Boolean(r.signal) || ESGOTOU.test(tudo));
  return { ok, esgotou, saida: tudo.split('\n').slice(-15).join('\n') };
}
const ESGOTOU = /\b(timed out (in|after)|exceeded timeout of|test timeout of|timeout of \d+ ?ms|timed out waiting)\b/i;

// ---------- código que já veio pronto ----------

const guardaDe = (raiz) => resolve(raiz, git(raiz, 'rev-parse', '--git-path', 'forja-tempo-guarda'));
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

/** Devolve o que um "--ja-existe" interrompido tenha deixado guardado. Roda antes de qualquer comando. */
export function devolverGuarda(raiz) {
  const pasta = tentar(() => guardaDe(raiz)), lista = join(pasta, 'lista.json');
  if (!pasta || !existsSync(lista)) return false;
  const g = JSON.parse(readFileSync(lista, 'utf8'));
  if (g.pid !== process.pid && vivo(g.pid)) return false;
  for (const [k, f] of g.arquivos.entries()) { mkdirSync(dirname(join(raiz, f)), { recursive: true }); copyFileSync(join(pasta, String(k)), join(raiz, f)); }
  rmSync(pasta, { recursive: true, force: true });
  return true;
}

// Tira o código, vê o teste falhar e devolve. Quem tira e devolve é o script, para não virar atalho.
function semOCodigo(raiz, i, lista, cmd) {
  const arquivos = lista.split(',').map((f) => f.trim().replaceAll('\\', '/').replace(/^\.\//, '')).filter(Boolean), mexidos = mudados(raiz, i.desde);
  if (!arquivos.length) falhar('Diga em --ja-existe os arquivos de código que já vieram prontos, separados por vírgula.');
  for (const f of arquivos) {
    if (!mexidos.includes(f) || !existsSync(join(raiz, f))) falhar(`${f} não é um arquivo criado ou mudado neste item.`);
    if (TESTE.test(f) || !CODIGO.test(f)) falhar(`${f} não é código do produto. Tirar o teste não prova nada.`);
  }
  const pasta = guardaDe(raiz);
  mkdirSync(pasta, { recursive: true });
  for (const [k, f] of arquivos.entries()) copyFileSync(join(raiz, f), join(pasta, String(k)));
  writeFileSync(join(pasta, 'lista.json'), JSON.stringify({ pid: process.pid, arquivos }));
  try {
    for (const f of arquivos) {
      const antes = tentar(() => execFileSync('git', ['show', `${i.desde}:${f}`], { cwd: raiz, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }), null);
      if (antes === null) rmSync(join(raiz, f)); else writeFileSync(join(raiz, f), antes);
    }
    return rodar(raiz, cmd);
  } finally { devolverGuarda(raiz); }
}

const SKILL = { spec: 'spec', teste: 'testes', codigo: null, seguranca: 'seguranca', tela: 'gravar-demo', commit: 'commit', revisao: null, ci: 'babysit-pr' };
const PEDE = {
  spec: (i, c) => `Escreva a spec curta em openspec/changes/${i.id}/. A aprovação do plano vale por ela: não pare para perguntar; o que decidir sozinho vai em "Decidido sem perguntar". Depois: ${c} feito`,
  teste: (i, c) => `Escreva o teste e veja falhar pelo motivo certo. Depois: ${c} feito --comando "<comando que roda só esse teste>"`,
  codigo: (i, c) => `Escreva o código até este comando passar, sem mudar o que o teste cobra: ${i.comando}\nDepois: ${c} feito. Falhou? Rode "feito" do mesmo jeito: ele conta as tentativas.`,
  seguranca: (i, c) => `Confira o que esta mudança abre: quem pode ver e mudar, entrada de fora, segredo, dado de outra empresa. Depois: ${c} feito --nota "<o que conferiu e o que achou>"`,
  tela: (i, c) => `Abra a tela de verdade, no celular e no computador, e tire um print. Depois: ${c} feito --print <arquivo>`,
  commit: (i, c) => `Faça commits pequenos no padrão da skill. Depois: ${c} feito`,
  ci: (i, c) => `Conserte o que o CI reprovou, sem afrouxar teste nem regra. Depois: ${c} feito, que roda todos os testes daqui`,
  revisao: (i, c) => `Procure defeito grave no que este bloco fez, medindo e testando, não só lendo. Leia references/revisao.md. Defeito grave: ${c} grave "<título>". Depois: ${c} feito --seguranca "..." --volume "..." --simultaneo "..." --arquitetura "..."`,
};

function conferirPasso(raiz, t, i, v) {
  const passo = i.passos[i.passo];
  const nota = (n) => (String(v[n] ?? '').trim().length >= 15 ? v[n].trim() : falhar(`Falta --${n} com o que você conferiu e o que achou.`));
  if (passo === 'spec') {
    const pasta = `openspec/changes/${i.id}`;
    if (!existsSync(join(raiz, pasta))) falhar(`Não achei ${pasta}/.`);
    const validador = join(dirname(EU), '../../spec/scripts/spec.mjs');
    if (existsSync(validador)) { const r = spawnSync(process.execPath, [validador, 'validar', pasta], { cwd: raiz, encoding: 'utf8' }); if (r.status) falhar(`A spec tem erro:\n${r.stdout}${r.stderr}`); }
    else if (!existsSync(join(raiz, pasta, 'proposal.md'))) falhar(`Falta ${pasta}/proposal.md.`);
  } else if (passo === 'teste') {
    if (!v.comando) falhar('Falta --comando com o comando que roda só esse teste.');
    if (!mudados(raiz, i.desde).some((f) => TESTE.test(f) && CODIGO.test(f))) falhar('Nenhum arquivo de teste mudou neste item.');
    const pronto = v['ja-existe'], r = pronto ? semOCodigo(raiz, i, pronto, v.comando) : rodar(raiz, v.comando);
    if (r.esgotou) falhar(`O tempo do teste esgotou, e isso não mostra que ele falha pelo motivo certo. Rode de novo com a máquina mais livre:\n${r.saida}`);
    if (r.ok) falhar(pronto ? 'O teste passa até sem esse código. Ele não prova nada: faça-o cobrar o que o código faz.'
      : `O teste já passa sem o código. Ele não prova nada: faça-o cobrar o que ainda não existe. O código já veio pronto de um ajudante? Rode de novo com --ja-existe "<arquivos>", que o script tira, confere e devolve.`);
    i.comando = v.comando; i.casos = contarTestes(raiz).casos;
    if (pronto) i.jaExistia = pronto;
    return `${pronto ? 'Sem o código que já existia, o' : 'O'} teste falhou, como esperado${pronto ? '; o código foi devolvido' : ''}. Confira se foi pelo motivo certo:\n${r.saida}`;
  } else if (passo === 'codigo') {
    const c = contarTestes(raiz);
    if (c.casos < i.casos) falhar(`Há ${i.casos - c.casos} teste(s) a menos do que quando o teste foi escrito. Devolva antes de seguir.`);
    const r = rodar(raiz, i.comando);
    if (!r.ok) return tentativa(raiz, t, i, r);
  } else if (passo === 'ci') {
    const r = rodar(raiz, t.testes);
    if (!r.ok) return tentativa(raiz, t, i, r);
  } else if (passo === 'seguranca') i.seguranca = nota('nota');
  else if (passo === 'tela') {
    const f = v.print && resolve(raiz, v.print);
    if (!f || !existsSync(f) || !/\.(png|jpe?g|webp)$/i.test(f)) falhar('Falta --print com o arquivo da imagem.');
    if (statSync(f).mtimeMs < i.comecouEm) falhar('Esse print é de antes deste item.');
  } else if (passo === 'commit') {
    const s = soltos(raiz);
    if (s.length) falhar(`Ainda há mudança sem commit:\n${s.slice(0, 10).join('\n')}`);
    const titulos = git(raiz, 'log', '--no-merges', '--format=%s', `${i.desde}..HEAD`).split('\n').filter(Boolean);
    if (!titulos.length) falhar('Nenhum commit neste item.');
    const ruim = titulos.find((x) => !COMMIT.test(x));
    if (ruim) falhar(`Título fora do padrão: "${ruim}". Use tipo(escopo): descrição.`);
  } else if (passo === 'revisao') i.revisao = Object.fromEntries(['seguranca', 'volume', 'simultaneo', 'arquitetura'].map((n) => [n, nota(n)]));
  return '';
}

function tentativa(raiz, t, i, { saida, esgotou }) {
  const guarde = `Guarde o que fez com: git stash push -u -m "tempo: ${i.id}" -- . ":!${PASTA}" ":!${DIARIO}"\nDepois: ${comando(raiz)} proximo`;
  if (esgotou) {
    i.esgotou = (i.esgotou ?? 0) + 1;
    if (i.esgotou < TENTATIVAS) { salvar(raiz, t); return { falhou: `O tempo esgotou (${i.esgotou} de ${TENTATIVAS}). Não conta como teste que falhou. Feche o que estiver pesado (servidor, navegador, outro teste) e rode de novo.\n${saida}` }; }
    estacionar(raiz, t, i, `o tempo do teste esgotou ${i.esgotou} vezes; pode ser a máquina, não o código`);
    return { falhou: `O tempo esgotou ${i.esgotou} vezes. "${i.titulo}" ficou estacionado; quando a máquina estiver livre, use: ${comando(raiz)} devolver ${i.id} "<motivo>".\n${guarde}\n${saida}` };
  }
  i.falhas++; i.primeiraFalha ??= agora();
  const insistiu = min(agora() - i.primeiraFalha);
  if (i.falhas < TENTATIVAS && insistiu < INSISTENCIA) { salvar(raiz, t); return { falhou: `Ainda falha (tentativa ${i.falhas} de ${TENTATIVAS}).\n${saida}` }; }
  estacionar(raiz, t, i, `${i.falhas} tentativas em ${insistiu} min`);
  return { falhou: `Falhou ${i.falhas} vez(es) em ${insistiu} min. Pare de insistir: "${i.titulo}" ficou estacionado e vai para o relatório.\n${guarde}\n${saida}` };
}

function estacionar(raiz, t, i, motivo) {
  i.estado = 'estacionado'; i.motivo = motivo; registrar(t, 'estacionado', `${i.titulo}: ${motivo}`); salvar(raiz, t);
}

// ---------- trilho ----------

const noFim = (b) => agora() >= b.fim - (b.fim - b.inicio) * FECHAMENTO;
const faltaCi = (b) => Boolean(b.fechadoEm && b.commit && !b.ci);

export function proximo(raiz, t = aberto(raiz)) {
  const c = comando(raiz), b = blocoAtual(t), semCi = t.blocos.filter(faltaCi).map((x) => t.blocos.indexOf(x) + 1);
  if (!b) return semCi.length ? `Todos os blocos estão fechados. Falta conferir o CI do PR (bloco ${semCi.join(', ')}): ${c} pr` : `Todos os blocos estão fechados. Agora: ${c} encerrar`;
  if (t.pausadoEm) return `Turno em pausa. Para voltar: ${c} retomar`;
  let i = itemAtual(t);
  const n = t.blocos.indexOf(b) + 1, fechando = noFim(b);
  if (!i) {
    const s = soltos(raiz);
    if (s.length) return `Antes de pegar outro item, faça commit ou guarde com git stash o que está solto:\n${s.slice(0, 10).join('\n')}`;
    const fila = b.itens.filter((x) => x.estado === 'fila');
    // No fim do bloco nada novo entra, mas a última revisão continua obrigatória.
    i = fechando ? fila.find((x) => x.grave) ?? fila.filter((x) => x.tipo === 'revisao').at(-1) : fila[0];
    if (!i) return `Bloco ${n}: ${fechando && fila.length ? 'hora de fechar, nada novo entra' : 'itens terminados'}. Agora: ${c} fechar-bloco`;
    if (fechando) for (const x of fila) if (x !== i && !x.grave) { x.estado = 'adiado'; x.motivo = 'o tempo do bloco acabou'; }
    Object.assign(i, { estado: 'andando', comecouEm: agora(), desde: git(raiz, 'rev-parse', 'HEAD') });
    salvar(raiz, t);
  }
  const passo = i.passos[i.passo], skill = SKILL[passo];
  return [`Objetivo: ${t.objetivo}`, `Bloco ${n} de ${t.blocos.length} · faltam ${dura(Math.max(0, min(b.fim - agora())))} neste bloco e ${dura(Math.max(0, resta(t)))} no turno`,
    `Item: ${i.titulo} (${i.id})`, ...i.passos.map((p, k) => `${k < i.passo ? '✅' : k === i.passo ? '👉' : '⏳'} ${p}`), '',
    `Agora: ${PEDE[passo](i, c)}`, ...(!skill ? [] : [temSkill(raiz, skill) ? `Abra e siga a skill ${skill}.` : `A skill ${skill} não está instalada: siga só o texto acima. Não precisa anotar.`]),
    `Não pode quebrar: ${t.naoQuebrar.join('; ') || '-'} · Fora: ${t.foraDeEscopo.join('; ') || '-'}`,
    ...(semCi.length ? [`O PR do bloco ${semCi.join(', ')} ainda não foi visto verde. Entre um passo e outro: ${c} pr`] : [])].join('\n');
}

function feito(raiz, v) {
  const t = aberto(raiz), i = itemAtual(t) ?? falhar(`Nenhum item andando. Rode: ${comando(raiz)} proximo`);
  const r = conferirPasso(raiz, t, i, v);
  if (r?.falhou) { console.log(r.falhou); process.exitCode = 1; return; }
  i.passo++; i.falhas = 0; delete i.primeiraFalha; delete i.esgotou; t.empurroes = 0;
  if (i.passo >= i.passos.length) { i.estado = 'feito'; i.ate = git(raiz, 'rev-parse', 'HEAD'); registrar(t, 'feito', i.titulo); }
  salvar(raiz, t);
  console.log([r, proximo(raiz, t)].filter(Boolean).join('\n\n'));
}

// ---------- começo e fim ----------

function comecar(raiz) {
  const t = turnoAtual(raiz) ?? falhar('Não há plano. Use planejar primeiro.');
  if (t.estado !== 'proposto') falhar('Este turno já começou.');
  if (!(agora() - (t.ganchoEm ?? 0) < 60_000)) falhar(`As travas não estão ativas nesta sessão. Rode "${comando(raiz)} ligar" e peça para o usuário abrir uma sessão nova. Sem elas o turno não começa.`);
  if (!t.aprovado) falhar('O usuário ainda não aprovou. Mostre o plano e peça que ele responda "aprovado". Quem registra a resposta é o gancho, não você.');
  exigirEscolhas(raiz);
  const branch = git(raiz, 'branch', '--show-current');
  if (!branch || ['main', 'master', padrao(raiz)].includes(branch)) falhar('Crie uma branch de trabalho antes: o turno não roda na principal.');
  const s = soltos(raiz);
  if (s.length) falhar(`Há mudança sem commit de antes do turno. Resolva com o usuário:\n${s.slice(0, 10).join('\n')}`);
  const r = rodar(raiz, t.testes);
  if (!r.ok) falhar(`Os testes já falham antes de começar. Conserte ou combine com o usuário:\n${r.saida}`);
  t.base = contarTestes(raiz); t.inicio = agora(); t.fim = t.inicio + t.horas * 3600_000; t.estado = 'aberto'; t.commitInicial = git(raiz, 'rev-parse', 'HEAD'); t.branch = branch;
  abrirBloco(t); registrar(t, 'comecou', branch); salvar(raiz, t);
  console.log(`Turno aberto até ${new Date(t.fim).toISOString().slice(0, 16)} UTC. ${t.base.casos} casos de teste no começo.\n\n${proximo(raiz, t)}`);
}
const padrao = (raiz) => tentar(() => git(raiz, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD')).replace(/^origin\//, '');
const abrirBloco = (t) => { const b = blocoAtual(t); if (b) { b.inicio = agora(); b.fim = Math.min(t.fim, b.inicio + BLOCO * 60_000); } };

// A skill é de outro bloco da Forja: sem ela, ou sem o documento, a lista é vazia.
function regrasDaIa(raiz, t) {
  const script = join(dirname(EU), '../../regras-de-negocio/scripts/regras.mjs');
  if (!existsSync(script)) return [];
  return tentar(() => JSON.parse(execFileSync(process.execPath, [script, 'pendentes', '--desde', t.commitInicial, '--json'], { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })), []);
}

function fecharBloco(raiz) {
  const t = aberto(raiz), b = blocoAtual(t) ?? falhar(`Todos os blocos estão fechados. Rode: ${comando(raiz)} encerrar`);
  const i = itemAtual(t);
  if (i) falhar(`"${i.titulo}" ainda está andando. Termine ou use estacionar.`);
  const fila = b.itens.filter((x) => x.estado === 'fila');
  if (fila.length) falhar(`Ainda há item na fila: ${fila.map((x) => x.titulo).join('; ')}. Rode: ${comando(raiz)} proximo`);
  if (soltos(raiz).length) falhar('Há mudança sem commit.');
  const c = contarTestes(raiz);
  if (c.casos < t.base.casos) falhar(`O projeto tem ${t.base.casos - c.casos} teste(s) a menos do que no começo. Devolva.`);
  if (c.pulados > t.base.pulados) falhar('Há teste novo pulado ou com .only. Tire.');
  const r = rodar(raiz, t.testes);
  if (r.esgotou && (b.esgotou = (b.esgotou ?? 0) + 1) < TENTATIVAS) { salvar(raiz, t); falhar(`O tempo dos testes esgotou (${b.esgotou} de ${TENTATIVAS}). Não conta como falha. Feche o que estiver pesado e rode de novo:\n${r.saida}`); }
  if (!r.ok) {
    b.falhas = r.esgotou ? TENTATIVAS : (b.falhas ?? 0) + 1;
    if (b.falhas < TENTATIVAS) { salvar(raiz, t); falhar(`O bloco não fecha com teste falhando (tentativa ${b.falhas} de ${TENTATIVAS}):\n${r.saida}`); }
    t.interrompido = r.esgotou ? 'O tempo dos testes esgotou várias vezes no fim do bloco' : 'Os testes continuaram falhando no fim do bloco'; registrar(t, 'interrompido', t.interrompido);
    for (const x of t.blocos) if (!x.fechadoEm) { x.fechadoEm = agora(); x.vermelho = x === b; for (const y of x.itens) if (y.estado === 'fila') { y.estado = 'adiado'; y.motivo = 'turno interrompido'; } }
    salvar(raiz, t);
    console.log(`O turno para aqui: ${t.interrompido}. Nada novo entra. Rode: ${comando(raiz)} encerrar\n${r.saida}`);
    return;
  }
  t.base = c; b.fechadoEm = agora(); b.commit = git(raiz, 'rev-parse', 'HEAD'); t.empurroes = 0;
  registrar(t, 'bloco fechado', `${c.casos} casos de teste`);
  if (resta(t) < 10) for (const x of t.blocos) if (!x.fechadoEm) { x.fechadoEm = agora(); for (const y of x.itens) if (y.estado === 'fila') { y.estado = 'adiado'; y.motivo = 'o tempo acabou'; } }
  // Só as que ainda não foram mostradas neste turno. Não para o trabalho: o usuário responde quando puder.
  const regras = regrasDaIa(raiz, t).filter((r) => !(t.regrasMostradas ??= []).includes(r.codigo));
  t.regrasMostradas = [...(t.regrasMostradas ?? []), ...regras.map((r) => r.codigo)];
  abrirBloco(t); salvar(raiz, t);
  if (regras.length) console.log(`Regras de negócio que a IA criou neste bloco. Ponha no resumo e peça para o usuário confirmar quando puder, sem parar o turno:\n${regras.map((r) => `- ${r.codigo}: ${r.regra}`).join('\n')}\n`);
  console.log(`Bloco fechado: testes passando, ${c.casos} casos.\nFaça commit de docs/forja/, suba a branch e abra (ou atualize) o PR deste bloco, com um resumo curto. O merge é do usuário.\nDepois acompanhe até o CI ficar verde, sem parar o turno: ${comando(raiz)} pr\n\n${proximo(raiz, t)}`);
}

// ---------- PR e itens de volta ----------

// O script lê o CI: não vale o "está verde" de ninguém.
function conferirPr(raiz, v) {
  const t = aberto(raiz), faltam = t.blocos.filter(faltaCi), c = comando(raiz);
  if (!faltam.length) falhar('Nenhum bloco fechado esperando o CI.');
  const marcar = (estado, nota = '') => { for (const b of faltam) b.ci = { estado, nota }; t.empurroes = 0; registrar(t, 'ci', `${estado} ${nota}`.trim()); salvar(raiz, t); };
  if (v.sem !== undefined) {
    if (v.sem.trim().length < 10) falhar('Diga em --sem por que não há CI para conferir.');
    marcar('não conferido', v.sem.trim()); console.log(`Anotado para o relatório: ${v.sem.trim()}\n\n${proximo(raiz, t)}`); return;
  }
  const sha = git(raiz, 'rev-parse', 'HEAD');
  let runs;
  try { runs = JSON.parse(execFileSync('gh', ['api', `repos/{owner}/{repo}/commits/${sha}/check-runs?per_page=100`], { cwd: raiz, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60_000 })).check_runs; }
  catch { falhar(`Não consegui ler o CI do commit ${sha.slice(0, 7)}. Já subiu a branch? Sem remoto, sem gh ou sem CI: ${c} pr --sem "<motivo>"`); }
  if (!runs.length) falhar(`O CI ainda não começou neste commit. Siga trabalhando e confira depois. O projeto não tem CI? ${c} pr --sem "o projeto não tem CI"`);
  if (runs.some((r) => r.status !== 'completed')) { console.log('O CI ainda está rodando. Siga o trilho e confira de novo daqui a pouco.'); process.exitCode = 1; return; }
  const ruins = runs.filter((r) => !['success', 'neutral', 'skipped'].includes(r.conclusion)).map((r) => r.name);
  if (!ruins.length) { marcar('verde'); console.log(`CI verde: ${runs.length} verificação(ões).\n\n${proximo(raiz, t)}`); return; }
  // Cada commit vermelho conta uma vez. Mesmo limite da babysit-pr.
  t.ciVermelho = [...new Set([...(t.ciVermelho ?? []), sha])];
  if (t.ciVermelho.length >= TENTATIVAS) { marcar('vermelho', ruins.join(', ')); console.log(`O CI continua vermelho depois de ${TENTATIVAS} envios (${ruins.join(', ')}). Pare de insistir: vai para o relatório, e o usuário decide.\n\n${proximo(raiz, t)}`); return; }
  salvar(raiz, t);
  console.log(`CI vermelho (${t.ciVermelho.length} de ${TENTATIVAS}): ${ruins.join(', ')}.\nLeia a falha e conserte como na skill babysit-pr. Abra o conserto com: ${c} ci "<o que falhou>"`);
  process.exitCode = 1;
}

function abrirConserto(raiz, texto) {
  const t = aberto(raiz), i = novoItem({ titulo: `CI: ${texto}`, tipo: 'ci', porque: 'PR vermelho' });
  if (itensDe(t).some((x) => x.id === i.id)) i.id = `${i.id}-${itensDe(t).length}`;
  i.grave = true;
  let b = blocoAtual(t);
  // Todos os blocos fechados: o conserto ganha um bloco curto só dele.
  if (!b) { b = { pronto: 'CI do PR verde', itens: [], inicio: agora(), fim: agora() + 30 * 60_000 }; t.blocos.push(b); }
  const k = b.itens.findIndex((x) => x.estado === 'fila');
  b.itens.splice(k < 0 ? b.itens.length : k, 0, i); registrar(t, 'ci', i.titulo); salvar(raiz, t); console.log(proximo(raiz, t));
}

function devolver(raiz, id, motivo) {
  const t = aberto(raiz), i = itensDe(t).find((x) => x.id === id), b = blocoAtual(t) ?? falhar('Todos os blocos estão fechados: o item fica para o próximo turno.');
  if (!i || !['estacionado', 'adiado'].includes(i.estado)) falhar(`Não achei item estacionado com o id "${id ?? ''}". Os que há: ${itensDe(t).filter((x) => ['estacionado', 'adiado'].includes(x.estado)).map((x) => x.id).join(', ') || 'nenhum'}.`);
  if ((motivo ?? '').length < 10) falhar('Diga o que mudou para valer tentar de novo, entre aspas.');
  if (i.devolvido) falhar(`"${i.titulo}" já voltou uma vez. Agora quem decide é o usuário, no relatório.`);
  if (noFim(b)) falhar('O bloco está no fim, e nada novo entra. Devolva no próximo bloco.');
  const dono = t.blocos.find((x) => x.itens.includes(i));
  dono.itens.splice(dono.itens.indexOf(i), 1);
  Object.assign(i, { estado: 'fila', falhas: 0, devolvido: motivo, passo: Math.max(0, i.passos.indexOf('spec') === 0 && i.passo > 0 ? 1 : 0) });
  for (const x of ['motivo', 'primeiraFalha', 'esgotou', 'comando', 'casos']) delete i[x];
  // Antes da última revisão, para também ser revisado.
  const k = b.itens.findLastIndex((x) => x.tipo === 'revisao' && x.estado === 'fila');
  b.itens.splice(k < 0 ? b.itens.length : k, 0, i); registrar(t, 'devolvido', `${i.titulo}: ${motivo}`); salvar(raiz, t);
  console.log(`"${i.titulo}" voltou para a fila. Guardou o trabalho com git stash? Quando chegar a vez dele: git stash list e git stash pop. O código que voltar já pronto entra com --ja-existe.\n\n${proximo(raiz, t)}`);
}


const FALTA = '<!-- preencher -->';
export function relatorio(t, regras = []) {
  const lista = (e) => itensDe(t).filter((i) => i.estado === e && i.tipo !== 'revisao');
  const l = (x, f) => (x.length ? x.map(f) : ['- Nada.']);
  return [`# Turno de ${dura(t.horas * 60)} · ${t.id.slice(0, 10)}`, '', `**Objetivo:** ${t.objetivo}`, `**Tempo usado:** ${dura(min((t.encerradoEm ?? agora()) - t.inicio))} · **Branch:** \`${t.branch}\`${t.interrompido ? ` · **Interrompido:** ${t.interrompido}` : ''}`, '',
    '## Feito', '', ...l(lista('feito'), (i) => `- ${i.titulo}${i.grave ? ' (defeito grave, passou na frente)' : ''}${i.jaExistia ? ' (código já veio pronto; o teste foi visto falhar sem ele)' : ''}${i.devolvido ? ` (voltou para a fila: ${i.devolvido})` : ''}`), '',
    '## Não feito', '', ...l([...lista('estacionado'), ...lista('adiado')], (i) => `- ${i.titulo}: ${i.motivo}`), '',
    '## CI do PR', '', ...l(t.blocos.filter((b) => b.ci), (b) => `- Bloco ${t.blocos.indexOf(b) + 1}: ${b.ci.estado}${b.ci.nota ? `, ${b.ci.nota}` : ''}`), '',
    '## O que a revisão achou', '', ...l(itensDe(t).filter((i) => i.revisao), (i) => `- ${Object.entries(i.revisao).map(([k, v]) => `**${k}:** ${v}`).join(' ')}`), '',
    '## Ideias para você decidir', '', ...l(t.ideias, (i) => `- ${i}`), '',
    ...(regras.length ? ['## Regras de negócio que a IA criou', '', 'Valem no sistema, mas você ainda não confirmou:', '', ...regras.map((r) => `- ${r.codigo}: ${r.regra}`), ''] : []),
    '## Não foi provado', '', FALTA, '', '## Preciso de você', '', FALTA, ...t.dependeDeVoce.map((d) => `- ${d}`), '',
    '## Decidido sem perguntar', '', FALTA, ''].join('\n');
}

function encerrar(raiz) {
  const t = aberto(raiz), arq = join(raiz, PASTA, `${t.id}.md`);
  if (blocoAtual(t)) falhar(`Ainda há bloco aberto. Rode: ${comando(raiz)} proximo. Se o usuário pediu para parar: pausar.`);
  if (t.blocos.some(faltaCi)) falhar(`Falta conferir o CI do PR. Rode: ${comando(raiz)} pr. Sem remoto ou sem CI: pr --sem "<motivo>"`);
  if (!existsSync(arq)) { writeFileSync(arq, relatorio(t, regrasDaIa(raiz, t))); console.log(`Criei ${PASTA}/${t.id}.md. Troque cada "${FALTA}" pelo que é verdade (ou "Nada."), e rode encerrar de novo.`); process.exitCode = 1; return; }
  if (readFileSync(arq, 'utf8').includes(FALTA)) falhar(`O relatório ainda tem parte por preencher: ${PASTA}/${t.id}.md.`);
  t.estado = 'encerrado'; t.encerradoEm = agora(); registrar(t, 'encerrado', ''); salvar(raiz, t);
  console.log(`Turno encerrado. Faça commit de ${PASTA}/ e ${DIARIO}, suba, e mostre o relatório ao usuário no chat.`);
}

function pausar(raiz, t, quem) { if (!t.pausadoEm) { t.pausadoEm = agora(); registrar(t, 'pausa', quem); salvar(raiz, t); } }
function retomar(raiz) {
  const t = aberto(raiz);
  if (!t.pausadoEm) falhar('O turno não está em pausa.');
  const d = agora() - t.pausadoEm, b = blocoAtual(t);
  t.fim += d; if (b) b.fim += d;
  delete t.pausadoEm; registrar(t, 'retomada', dura(min(d))); salvar(raiz, t);
  console.log(proximo(raiz, t));
}

// ---------- ganchos ----------

const APROVA = /\b(aprov(o|ado|ada)|pode (come[cç]ar|ir|seguir|fazer|mandar)|manda (ver|bala)|bora|sim)\b/i;
const RESSALVA = /\b(n[aã]o|mas|por[eé]m|s[oó] que|antes|troca|tira|muda|coloca|acrescenta|espera)\b|\?/i;
const PEDE_TEMPO = /\b\d+\s*(h|hs|hrs?|horas?)\b/i, TRABALHO = /desenvolv|implement|trabalh|programa|sozinh|aut[oô]nom|codando/i;
export const aprovou = (t) => APROVA.test(t) && !RESSALVA.test(t);
export const pedeTurno = (t) => PEDE_TEMPO.test(t) && TRABALHO.test(t);
const PARE = /^(pare|para|parar|pausa|pausar|stop|chega)([ ,]+(tudo|agora|a[ií]|j[aá]|por favor|o turno|de desenvolver|de trabalhar))*[ .!]*$/i;

// O comando é lido como texto: barra o descuido, não um script escrito para fugir.
export function barrar(t, { tool_name: nome = '', tool_input: d = {} }, raiz = '') {
  const c = nome === 'Bash' ? String(d.command ?? '') : '';
  const arq = String(d.file_path ?? d.notebook_path ?? '').replaceAll('\\', '/');
  if (arq.includes(`${PASTA}/`) && arq.endsWith('.json')) return 'o arquivo do turno só muda pelo script';
  if (c.includes(PASTA) && /\.json/.test(c) && /(>|\btee\b|\bsed\s+-i|\bmv\b|\bcp\b|\brm\b)/.test(c)) return 'o arquivo do turno só muda pelo script';
  if (/\.claude\/settings(\.local)?\.json$/.test(arq) || (/\.claude\/settings/.test(c) && /(>|\btee\b|\bsed\s+-i|\bmv\b|\bcp\b|\brm\b)/.test(c))) return 'as travas não mudam no meio do turno';
  if (/merge_pull_request$/.test(nome) || /\bgh\s+pr\s+merge\b/.test(c) || /\/pulls\/[^\s"']+\/merge\b/.test(c)) return 'o merge na principal é do usuário';
  const principal = ['main', 'master', padrao(raiz)].filter(Boolean).map((x) => x.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|');
  if (new RegExp(`\\bgit\\s+push\\b[^;&|\\n]*[\\s:](refs/heads/)?(${principal})(?=\\s|$|["';&|])`).test(c)) return 'push na principal é do usuário';
  if (/\bgit\s+push\b[^;&|\n]*\s(-f|--force)(?=[\s=-]|$)/.test(c)) return 'push forçado apaga trabalho';
  if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(nome) && CODIGO.test(arq)) {
    if (t.estado === 'proposto') return 'o plano ainda não foi aprovado e iniciado';
    if (t.pausadoEm) return 'o turno está em pausa';
    const i = itemAtual(t);
    if (!i) return 'nenhum item está andando; rode "proximo"';
    if (i.passos[i.passo] === 'spec') return 'a spec deste item vem antes do código';
    if (i.passos[i.passo] === 'teste' && !TESTE.test(arq)) return 'o teste deste item vem antes do código';
  }
  return null;
}

function gancho() {
  const e = JSON.parse(readFileSync(0, 'utf8')), ev = e.hook_event_name;
  const raiz = [e.cwd, process.env.CLAUDE_PROJECT_DIR].filter(Boolean).map(raizDe).find((r) => turnoAtual(r)) ?? raizDe(process.env.CLAUDE_PROJECT_DIR ?? e.cwd ?? process.cwd());
  const t = turnoAtual(raiz), c = comando(raiz);
  const contexto = (additionalContext) => console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: ev, additionalContext } }));
  if (ev === 'UserPromptSubmit') {
    const p = String(e.prompt ?? '').trim();
    if (!p || p.startsWith('<')) return;
    if (!t) { if (pedeTurno(p)) contexto('Parece pedido de trabalho longo da IA sozinha. Se for, use a skill tempo da Forja: ela planeja em blocos, pede uma aprovação só e guia passo a passo. Não comece a programar antes do plano aprovado.'); return; }
    if (t.estado === 'proposto') {
      if (aprovou(p)) { t.aprovado = { em: new Date().toISOString() }; salvar(raiz, t); contexto(`O usuário aprovou o plano. Agora: ${c} comecar`); }
      else contexto('Há um plano de turno esperando aprovação, e esta mensagem não foi lida como aprovação limpa. Se pede mudança, ajuste e planeje de novo. Se parece um sim, peça para responder só "aprovado".');
      return;
    }
    if (PARE.test(p)) { pausar(raiz, t, 'usuário'); contexto('O usuário pediu para parar: o turno está em pausa. Responda a ele e não continue o trabalho.'); return; }
    contexto(`Turno da Forja em andamento. Responda ao usuário e volte ao trilho.\n${proximo(raiz, t)}`);
  } else if (ev === 'SessionStart') {
    if (t?.estado === 'aberto') contexto(`Há um turno da Forja em andamento; o contexto pode ter sido resumido. Siga a skill tempo.\n${proximo(raiz, t)}`);
  } else if (ev === 'PreToolUse') {
    if (!t) return;
    if (e.tool_name === 'Bash' && /tempo\.mjs"?\s+comecar\b/.test(e.tool_input?.command ?? '')) { t.ganchoEm = agora(); salvar(raiz, t); }
    const motivo = barrar(t, e, raiz);
    if (!motivo) return;
    registrar(t, 'barrado', motivo); salvar(raiz, t);
    if (existsSync(join(raiz, DIARIO))) tentar(() => anotar(raiz, { skill: 'tempo', tipo: 'travou', oQue: motivo, feito: 'Barrado', quem: 'tempo' }));
    console.error(`Barrado pelo turno da Forja: ${motivo}. Não contorne. Próximo passo: ${c} proximo`);
    process.exit(2);
  } else if (ev === 'Stop') {
    if (t?.estado !== 'aberto' || t.pausadoEm) return;
    // Empurra até 3 vezes sem avanço. Depois deixa parar, para não gastar o plano do usuário girando em falso.
    t.empurroes = (t.empurroes ?? 0) + 1;
    if (t.empurroes > 3) { registrar(t, 'parou', 'sem avanço depois de 3 lembretes'); salvar(raiz, t); return; }
    salvar(raiz, t);
    console.log(JSON.stringify({ decision: 'block', reason: `O turno da Forja ainda não terminou. Se você espera algo em segundo plano, aguarde o resultado. Senão, siga:\n${proximo(raiz, t)}` }));
  }
}

export function ligar(raiz) {
  const arq = join(raiz, '.claude/settings.json');
  if (!existsSync(join(raiz, '.claude/skills/tempo/scripts/tempo.mjs'))) falhar('A skill tempo não está em .claude/skills deste projeto. Rode "npx github:MathSMB/forja init --blocos rotina". Fora do Claude Code as travas não existem.');
  let cfg = {};
  if (existsSync(arq)) try { cfg = JSON.parse(readFileSync(arq, 'utf8')); } catch { falhar('.claude/settings.json não é um JSON válido. Corrija e rode de novo.'); }
  let mudou = false;
  for (const [ev, matcher] of [['UserPromptSubmit'], ['SessionStart'], ['Stop'], ['PreToolUse', 'Bash|Edit|Write|MultiEdit|NotebookEdit|mcp__.*merge_pull_request']]) {
    const l = ((cfg.hooks ??= {})[ev] ??= []);
    if (JSON.stringify(l).includes('tempo.mjs')) continue;
    l.push({ ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/.claude/skills/tempo/scripts/tempo.mjs" gancho', timeout: 20 }] });
    mudou = true;
  }
  if (mudou) writeFileSync(arq, `${JSON.stringify(cfg, null, 2)}\n`);
  return mudou;
}

// ---------- linha de comando ----------

function principal() {
  const opcoes = Object.fromEntries(['ja-existe', 'sem', 'comando', 'nota', 'print', 'seguranca', 'volume', 'simultaneo', 'arquitetura'].map((o) => [o, { type: 'string' }]));
  const { values: v, positionals: [cmd, ...resto] } = parseArgs({ allowPositionals: true, options: opcoes });
  const raiz = raizDe(process.cwd()), texto = resto.join(' ').trim();
  if (devolverGuarda(raiz)) console.log('Um teste sem o código foi interrompido antes. Devolvi os arquivos ao lugar.\n');
  const precisa = () => texto || falhar('Falta o texto, entre aspas.');
  if (cmd === 'ligar') console.log(ligar(raiz) ? 'Travas ligadas em .claude/settings.json. Valem a partir da próxima sessão.' : 'As travas já estavam ligadas.');
  else if (cmd === 'planejar') {
    if (turnoAtual(raiz)?.estado === 'aberto') falhar('Já há um turno em andamento.');
    const t = montarPlano(JSON.parse(readFileSync(precisa(), 'utf8')), exigirEscolhas(raiz)), velho = turnoAtual(raiz);
    if (velho) t.id = velho.id;
    salvar(raiz, t); console.log(`${mostrarPlano(t)}\n\nMostre isto ao usuário e peça para responder "aprovado".`);
  } else if (cmd === 'comecar') comecar(raiz);
  else if (cmd === 'proximo') console.log(proximo(raiz));
  else if (cmd === 'feito') feito(raiz, v);
  else if (cmd === 'estacionar') { const t = aberto(raiz), i = itemAtual(t) ?? falhar('Nenhum item andando.'); if (i.tipo === 'revisao') falhar('A revisão não se pula.'); estacionar(raiz, t, i, precisa()); console.log(proximo(raiz, t)); }
  else if (cmd === 'grave') {
    const t = aberto(raiz), b = blocoAtual(t) ?? falhar('Todos os blocos estão fechados.'), i = novoItem({ titulo: precisa(), tipo: 'correcao', porque: 'defeito grave' });
    i.grave = true; if (itensDe(t).some((x) => x.id === i.id)) falhar('Esse item já existe.');
    const k = b.itens.findIndex((x) => x.estado === 'fila' || (x.estado === 'andando' && x.tipo === 'revisao'));
    // Achado durante a revisão: ela volta para a fila e confere de novo depois do conserto.
    if (b.itens[k]?.estado === 'andando') b.itens[k].estado = 'fila';
    b.itens.splice(k < 0 ? b.itens.length : k, 0, i); registrar(t, 'grave', i.titulo); salvar(raiz, t); console.log(proximo(raiz, t));
  } else if (cmd === 'ideia') { const t = aberto(raiz); t.ideias.push(precisa()); salvar(raiz, t); console.log('Anotado para o usuário decidir. Não faça agora.'); }
  else if (cmd === 'devolver') devolver(raiz, resto[0], resto.slice(1).join(' ').trim());
  else if (cmd === 'pr') conferirPr(raiz, v);
  else if (cmd === 'ci') abrirConserto(raiz, precisa());
  else if (cmd === 'fechar-bloco') fecharBloco(raiz);
  else if (cmd === 'pausar') { pausar(raiz, aberto(raiz), 'IA'); console.log('Turno em pausa: o relógio parou.'); }
  else if (cmd === 'retomar') retomar(raiz);
  else if (cmd === 'encerrar') encerrar(raiz);
  else if (cmd === 'status') { const t = turnoAtual(raiz); console.log(!t ? 'Nenhum turno.' : t.estado === 'proposto' ? mostrarPlano(t) : `${itensDe(t).map((i) => `${i.estado}: ${i.titulo}`).join('\n')}\n\nFaltam ${dura(Math.max(0, resta(t)))}.`); }
  else falhar('Use: tempo.mjs ligar | planejar <plano.json> | comecar | proximo | feito | estacionar | devolver | grave | ideia | fechar-bloco | pr | ci | pausar | retomar | encerrar | status');
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(EU)) {
  // Erro no gancho nunca trava a sessão do usuário. process.exit(2), que barra, não passa por aqui.
  if (process.argv[2] === 'gancho') tentar(gancho);
  else try { principal(); } catch (e) {
    const uso = e instanceof ErroDeUso || String(e.code).startsWith('ERR_PARSE_ARGS') || e instanceof SyntaxError || e.code === 'ENOENT';
    console.error(uso ? e.message : e); process.exitCode = uso ? 2 : 1;
  }
}
