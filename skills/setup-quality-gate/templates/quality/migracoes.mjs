// quality/migracoes.mjs
// Lê as migrações de banco do PR e aponta as que podem perder dado ou derrubar o sistema no ar.
//
// Uso (no CI): BASE=<sha da base> PR_BODY="..." node quality/migracoes.mjs
//
// Reprova: SQL que apaga, renomeia, troca tipo ou exige valor sem padrão; e mudança em migração que já está na principal.
// Avisa:   o mesmo em migração escrita em código (Rails, Django, Alembic, Laravel, Knex...), que ele lê só por cima.
// De propósito? Ponha na descrição do PR a linha "Migração: <por que é seguro>". Aí passa com aviso, e o merge é de uma
// pessoa: migração é sempre risco alto (quality/risk.mjs).
//
// Config opcional em quality/gate.config.json: "migracoes": { "pastas": ["banco/scripts/"] }
//
// Instalado pela skill setup-quality-gate. Arquivo protegido: mudanças passam por revisão humana.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PASTA = /(^|\/)(migrations?|db\/migrate|alembic\/versions|db\/changelogs?|drizzle)\//i, FLYWAY = /(^|\/)[VB]\d[\w.]*__[^/]+\.sql$/;
const FORA = /(^|\/)(node_modules|tests?|testes|__tests__|fixtures|meta)\/|(^|\/)(R__|U\d[\w.]*__)[^/]*$|[._-]down\.\w+$|(^|\/)(down\.sql|__init__\.py|README\.md)$/i;
const LE = /\.(sql|py|rb|php|[cm]?[jt]s|java|kt|cs|xml|ya?ml)$/i;
/** Migração, pelo caminho. O risk.mjs usa a mesma função. */
export const ehMigracao = (f, pastas = []) => LE.test(f) && !FORA.test(f) && (PASTA.test(f) || FLYWAY.test(f) || pastas.some((p) => f.startsWith(p)));

// ---------- SQL ----------

/** Separa os comandos, com a linha de cada um, sem se perder em texto, comentário e corpo de função. */
function comandos(sql) {
  const saida = [];
  let atual = '', linha = 1, inicio = 0;
  const pula = (ate) => { for (const c of sql.slice(i, ate)) if (c === '\n') linha++; i = ate - 1; };
  const fecha = () => { if (atual.trim()) saida.push({ texto: atual.replace(/\s+/g, ' ').trim(), linha: inicio }); atual = ''; inicio = 0; };
  let i = 0;
  for (; i < sql.length; i++) {
    const c = sql[i], resto = sql.slice(i, i + 64);
    if (resto.startsWith('--') || (c === '#' && /^#\s/.test(resto))) { const f = sql.indexOf('\n', i); pula(f < 0 ? sql.length : f); atual += ' '; continue; }
    if (resto.startsWith('/*')) { const f = sql.indexOf('*/', i + 2); pula(f < 0 ? sql.length : f + 2); atual += ' '; continue; }
    const cifrao = resto.match(/^\$\w*\$/)?.[0];
    if (cifrao) {
      const f = sql.indexOf(cifrao, i + cifrao.length), fim = f < 0 ? sql.length : f, corpo = sql.slice(i + cifrao.length, fim);
      if (/^\s*do\b/i.test(atual)) saida.push(...comandos(corpo).map((x) => ({ texto: x.texto.replace(/^(begin|then|else|if\b.*?\bthen)\s+/i, ''), linha: linha + x.linha - 1 })));
      pula(Math.min(sql.length, fim + cifrao.length)); atual += " '' "; continue;
    }
    if (c === "'") { let f = i + 1; while (f < sql.length && (sql[f] !== "'" || sql[f + 1] === "'")) f += sql[f] === "'" ? 2 : 1; pula(Math.min(sql.length, f + 1)); atual += "''"; continue; }
    if (c === ';') { fecha(); continue; }
    if (!inicio && /\S/.test(c)) inicio = linha;
    if (c === '\n') linha++;
    atual += c;
  }
  fecha();
  return saida;
}

const NOME = String.raw`((?:["\`\[]?[\w$-]+["\`\]]?\s*\.\s*)*["\`\[]?[\w$-]+["\`\]]?)`;
const limpo = (n) => (n ?? '').replace(/["`[\]\s]/g, '').split('.').pop().toLowerCase();
/** Divide "ADD a int, DROP b" nas vírgulas de fora dos parênteses. */
const partes = (t) => { const r = ['']; let n = 0; for (const c of t) { if (c === '(') n++; if (c === ')') n--; if (c === ',' && !n) r.push(''); else r[r.length - 1] += c; } return r.map((x) => x.trim()); };

const ETAPAS = 'Faça em etapas: crie o novo, copie os dados, publique o código que usa o novo e só remova o antigo em outro PR.';
const RISCO = {
  apaga: ['apaga dado que não volta com o rollback do código', 'Publique antes a versão que não usa mais isso, faça backup e apague em outro PR.'],
  renomeia: ['quebra a versão do código que ainda está no ar', ETAPAS],
  tipo: ['pode perder ou recusar valor já gravado, e travar a tabela', ETAPAS],
  obrigatoria: ['falha se a tabela já tiver linhas', 'Crie opcional ou com DEFAULT, preencha as linhas antigas e só depois torne obrigatória.'],
  todas: ['atinge todas as linhas da tabela', 'Ponha um WHERE com o que deve mudar.'],
};

/** Achados de um SQL. novas: tabelas criadas neste PR, ainda sem dado. */
export function lerSql(sql, novas = new Set()) {
  // O que desfaz a migração (goose, dbmate, sql-migrate) não roda na publicação.
  const corte = sql.search(/^\s*--\s*(\+goose\s+down|\+migrate\s+down|migrate:down|@?undo)\b/im);
  const lista = comandos(corte < 0 ? sql : sql.slice(0, corte)), achados = [];
  const criadas = new Set([...novas, ...lista.map((c) => c.texto.match(new RegExp(String.raw`^create\s+(?:global\s+|local\s+)?(?:temp(?:orary)?\s+|unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?${NOME}`, 'i'))?.[1]).filter(Boolean).map(limpo)]);
  // SQLite não altera coluna: cria new_X, copia, apaga X e renomeia. O dado continua lá.
  const refeitas = new Set(lista.map((c) => c.texto.match(new RegExp(String.raw`^alter\s+table\s+${NOME}\s+rename\s+to\s+${NOME}`, 'i'))).filter((m) => m && criadas.has(limpo(m[1]))).map((m) => limpo(m[2])));
  const vazia = (t) => criadas.has(limpo(t)) || refeitas.has(limpo(t));
  for (const { texto: t, linha } of lista) {
    const acha = (tipo, oQue) => achados.push({ tipo, oQue, linha });
    let m;
    if ((m = t.match(/^drop\s+table\s+(?:if\s+exists\s+)?(.+)$/i))) { const a = partes(m[1].replace(/\s+(cascade|restrict)$/i, '')).filter((x) => !vazia(x)); if (a.length) acha('apaga', `apaga a tabela ${a.map(limpo).join(', ')}`); }
    else if ((m = t.match(/^drop\s+(schema|database)\s+(?:if\s+exists\s+)?(\S+)/i))) acha('apaga', `apaga o ${m[1].toLowerCase()} ${limpo(m[2])}`);
    else if ((m = t.match(/^truncate\s+(?:table\s+)?(?:only\s+)?(.+)$/i))) { if (!vazia(m[1].split(/[\s,]/)[0])) acha('apaga', `esvazia ${limpo(m[1].split(/[\s,]/)[0])}`); }
    else if ((m = t.match(new RegExp(String.raw`^(?:with\b.*\)\s*)?delete\s+from\s+(?:only\s+)?${NOME}`, 'i')))) { if (!/\b(where|using)\b/i.test(t) && !vazia(m[1])) acha('todas', `DELETE sem WHERE em ${limpo(m[1])}`); }
    else if ((m = t.match(new RegExp(String.raw`^update\s+(?:only\s+)?${NOME}(?:\s+as)?(?:\s+\w+)?\s+set\b`, 'i')))) { if (!/\bwhere\b/i.test(t) && !vazia(m[1]) && !preenche(t, lista)) acha('todas', `UPDATE sem WHERE em ${limpo(m[1])}`); }
    else if ((m = t.match(new RegExp(String.raw`^rename\s+table\s+${NOME}`, 'i')))) { if (!vazia(m[1])) acha('renomeia', `renomeia a tabela ${limpo(m[1])}`); }
    else if ((m = t.match(/^exec(?:ute)?\s+sp_rename\b/i))) acha('renomeia', 'renomeia tabela ou coluna');
    else if ((m = t.match(new RegExp(String.raw`^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${NOME}\s+(.+)$`, 'i')))) {
      const tab = limpo(m[1]);
      if (vazia(m[1])) continue;
      for (const p of partes(m[2])) {
        let n;
        if ((n = p.match(new RegExp(String.raw`^drop\s+(?:column\s+)?(?:if\s+exists\s+)?${NOME}`, 'i'))) && !/^drop\s+(constraint|index|key|primary|foreign|check|partition|default|period|system)\b/i.test(p)) acha('apaga', `apaga a coluna ${tab}.${limpo(n[1])}`);
        else if ((n = p.match(new RegExp(String.raw`^rename\s+to\s+`, 'i')))) acha('renomeia', `renomeia a tabela ${tab}`);
        else if ((n = p.match(new RegExp(String.raw`^rename\s+(?:column\s+)?${NOME}\s+to\s+`, 'i'))) && !/^rename\s+(constraint|index|key)\b/i.test(p)) acha('renomeia', `renomeia a coluna ${tab}.${limpo(n[1])}`);
        else if ((n = p.match(new RegExp(String.raw`^change\s+(?:column\s+)?${NOME}\s+${NOME}`, 'i')))) acha(limpo(n[1]) === limpo(n[2]) ? 'tipo' : 'renomeia', `muda a coluna ${tab}.${limpo(n[1])}`);
        else if ((n = p.match(new RegExp(String.raw`^modify\s+(?:column\s+)?${NOME}`, 'i')))) acha('tipo', `muda a coluna ${tab}.${limpo(n[1])}`);
        else if ((n = p.match(new RegExp(String.raw`^alter\s+(?:column\s+)?${NOME}\s+(.+)$`, 'i')))) {
          if (/^set\s+not\s+null/i.test(n[2])) acha('obrigatoria', `torna obrigatória a coluna ${tab}.${limpo(n[1])}`);
          else if (!/^(set\s+default|drop\s+(default|not\s+null|identity|expression)|add\s+generated|set\s+(statistics|storage|compression|generated|visible|invisible|\())/i.test(n[2])) acha('tipo', `troca o tipo de ${tab}.${limpo(n[1])}`);
        } else if ((n = p.match(new RegExp(String.raw`^add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?${NOME}\s+(.+)$`, 'i'))) && !/^add\s+(constraint|index|key|unique|primary|foreign|check|fulltext|spatial|partition|period)\b/i.test(p)
          && /\bnot\s+null\b/i.test(n[2]) && !/\bdefault\b|\bgenerated\b|\bidentity\b|\bauto_increment\b|\b\w*serial\b/i.test(n[2])) acha('obrigatoria', `cria a coluna obrigatória ${tab}.${limpo(n[1])} sem valor padrão`);
      }
    }
  }
  return achados;
}
/** Preencher coluna criada nesta mesma migração é o jeito certo de fazer em etapas. */
function preenche(t, lista) {
  const cols = [...t.replace(/^.*?\bset\b/i, '').matchAll(/(?:^|,)\s*["`[]?([\w$]+)["`\]]?\s*=/g)].map((m) => m[1].toLowerCase());
  const novas = new Set(lista.flatMap((c) => [...c.texto.matchAll(/\badd\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?["`[]?([\w$]+)/gi)].map((m) => m[1].toLowerCase())));
  return cols.length > 0 && cols.every((c) => novas.has(c));
}

// ---------- migração em código ----------

const CODIGO = [
  ['apaga', /\b(drop_table|remove_columns?|op\.drop_column|DeleteModel|RemoveField|dropTable(IfExists)?|dropColumns?|removeColumn|dropIfExists|DropTable|DropColumn|dropTimestamps|dropSoftDeletes)\b|Schema::drop\b|<drop(Table|Column)\b|^\s*-?\s*drop(Table|Column):/],
  ['renomeia', /\b(rename_column|rename_table|RenameField|RenameModel|renameColumn|renameTable|RenameColumn|RenameTable)\b|<rename(Table|Column)\b/],
  ['tipo', /\b(change_column|AlterField|alterColumn|changeColumn|AlterColumn|modifyDataType)\b|\balter_column\(.*type_=|->change\(\)|\.alter\(\)/],
];
/** Só até onde começa o "desfazer", quando ele vem depois. */
export function lerCodigo(texto) {
  const desfaz = texto.search(/^\s*(def (downgrade|down)\b|(public\s+|protected\s+|async\s+|override\s+)*(function\s+)?(down|Down)\s*\(|(public\s+|protected\s+|override\s+|void\s+)+Down\s*\(|(module\.)?exports\.down\b|export\s+(const|async\s+function|function)\s+down\b|(async\s+)?down\s*[:(]|<rollback\b|\s*rollback:)/m);
  const faz = texto.search(/^\s*(def (upgrade|up|change)\b|.*\b(up|Up)\s*[:(=])/m);
  const util = desfaz > 0 && (faz < 0 || faz < desfaz) ? texto.slice(0, desfaz) : texto;
  return util.split('\n').flatMap((l, i) => (/^\s*(#|\/\/|\*|\/\*|--)/.test(l) ? [] : CODIGO.filter(([, re]) => re.test(l)).slice(0, 1).map(([tipo]) => ({ tipo, oQue: l.trim().slice(0, 80), linha: i + 1 }))));
}

// ---------- o PR ----------

const git = (...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { encoding: 'utf8', maxBuffer: 64 << 20 });

/** arquivos: [{ status: A|M|D|R, caminho, antes }], ler: (caminho) => texto */
export function conferir(arquivos, ler, pastas = []) {
  const achados = [], eh = (f) => f && ehMigracao(f, pastas);
  const novos = arquivos.filter((a) => ['A', 'C'].includes(a.status) && eh(a.caminho));
  for (const a of arquivos.filter((x) => ['M', 'D', 'R'].includes(x.status) && eh(x.antes ?? x.caminho)))
    achados.push({ arquivo: a.antes ?? a.caminho, linha: 1, nivel: 'erro', oQue: { M: 'mexe em migração que já está na principal', D: 'apaga migração que já está na principal', R: 'renomeia migração que já está na principal' }[a.status], risco: 'os bancos em que ela já rodou não recebem a mudança, e ficam diferentes', faca: 'Volte este arquivo e crie uma migração nova.' });
  const criadas = new Set();
  for (const a of novos.filter((x) => /\.sql$/i.test(x.caminho)).sort((x, y) => (x.caminho < y.caminho ? -1 : 1))) {
    const texto = ler(a.caminho);
    for (const { tipo, oQue, linha } of lerSql(texto, criadas)) achados.push({ arquivo: a.caminho, linha, nivel: 'erro', oQue, risco: RISCO[tipo][0], faca: RISCO[tipo][1] });
    for (const m of texto.matchAll(new RegExp(String.raw`\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?${NOME}`, 'gi'))) criadas.add(limpo(m[1]));
  }
  for (const a of novos.filter((x) => !/\.sql$/i.test(x.caminho)))
    for (const { tipo, oQue, linha } of lerCodigo(ler(a.caminho))) achados.push({ arquivo: a.caminho, linha, nivel: 'aviso', oQue, risco: RISCO[tipo][0], faca: RISCO[tipo][1] });
  return { achados, total: novos.length };
}

export function justificativa(corpo) {
  const l = String(corpo ?? '').replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/).map((x) => x.trim().replace(/^[-*>\s]+/, '').replace(/\*\*/g, '')).find((x) => /^migra[cç][aã]o\s*:/i.test(x));
  const t = l?.replace(/^[^:]*:/, '').trim() ?? '';
  return t.length >= 15 && !/^(n\/?a|nenhum)/i.test(t) ? t : '';
}

function principal() {
  const cfg = existsSync('quality/gate.config.json') ? JSON.parse(readFileSync('quality/gate.config.json', 'utf8')).migracoes ?? {} : {};
  const base = process.env.BASE || `origin/${process.env.QG_DEFAULT_BRANCH || 'main'}`;
  const arquivos = git('diff', '--name-status', '-M', `${base}...HEAD`).split('\n').filter(Boolean).map((l) => { const [s, a, b] = l.split('\t'); return { status: s[0], caminho: b ?? a, antes: b ? a : undefined }; });
  const { achados, total } = conferir(arquivos, (f) => git('show', `HEAD:${f}`), cfg.pastas);
  if (!achados.length) { console.log(total ? `Migrações: ${total} nova(s), nenhuma perigosa.` : 'Migrações: nenhuma neste PR.'); return; }
  const motivo = justificativa(process.env.PR_BODY), erros = achados.filter((a) => a.nivel === 'erro');
  const limpa = (t) => String(t).replace(/[\r\n]+/g, ' ').replaceAll('::', ': :'), prop = (t) => limpa(t).replaceAll('%', '%25').replaceAll(',', '%2C').replaceAll(':', '%3A');
  for (const a of achados) console.log(`::${a.nivel === 'erro' && !motivo ? 'error' : 'warning'} file=${prop(a.arquivo)},line=${a.linha}::Migração: ${limpa(a.oQue)}. Isso ${a.risco}. ${a.faca}`);
  const celula = (t) => limpa(t).replaceAll('|', '/').replace(/[<>`@]/g, '');
  const texto = ['## Migrações de banco', '', '| Onde | O que faz | O risco | O que fazer |', '| --- | --- | --- | --- |', ...achados.map((a) => `| ${celula(a.arquivo)}:${a.linha} | ${celula(a.oQue)} | ${a.risco} | ${a.faca} |`), '',
    motivo ? `Justificativa no PR: "${celula(motivo)}". Passou, e o merge é de uma pessoa.` : erros.length ? 'É de propósito? Escreva na descrição do PR a linha `Migração: <por que é seguro>` e rode de novo.' : 'Migração em código é lida só por cima: confira os pontos acima.'].join('\n');
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${texto}\n`); else console.log(`\n${texto}`);
  if (erros.length && !motivo) { console.log('\nÉ de propósito? Escreva na descrição do PR a linha "Migração: <por que é seguro>" e rode de novo.'); process.exitCode = 1; }
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) principal();
