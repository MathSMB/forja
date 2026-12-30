// quality/arquitetura.mjs
// Confere as decisões de arquitetura que viraram regra: quem não pode importar quem. Sem IA e sem dependências.
//
//   BASE=<sha da base> node quality/arquitetura.mjs    no PR: reprova só o que o PR trouxe de novo
//   node quality/arquitetura.mjs --tudo                lista tudo o que hoje fura as regras (não reprova)
//
// As regras ficam ao lado das ADRs, em docs/adr/regras.json. Sem o arquivo, não faz nada:
//   { "regras": [ {
//       "adr": "ADR-0003", "porque": "a tela fala com a API, nunca com o banco",
//       "de": ["src/telas/"], "exceto": ["src/telas/admin/"],
//       "naoPode": ["src/banco/", "pg", "@prisma/client", "java.sql"] } ] }
// Em "naoPode", o que termina com / é pasta do projeto; o resto é pacote ou namespace.
//
// Lê JavaScript, TypeScript, Vue, Svelte, Java, Kotlin, Python e Go. Em C# e PHP, só pacote ou namespace.
// Vê o import escrito no arquivo. Não segue o caminho indireto (tela → serviço → banco), que costuma ser o certo.
//
// Instalado pela skill setup-quality-gate. Arquivo protegido: mudanças passam por revisão humana.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const JS = /\.([cm]?[jt]sx?|vue|svelte|astro)$/i, LE = /\.([cm]?[jt]sx?|vue|svelte|astro|java|kt|py|go|cs|php)$/i;
const EXT = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.vue', '.svelte', '.astro', '.d.ts', '/index.ts', '/index.tsx', '/index.js', '/index.jsx', '/index.mjs', '/index.vue'];
const dir = posix.dirname, junta = (...p) => posix.normalize(posix.join(...p));

// ---------- imports de um arquivo ----------

/** [{ nome, linha, itens }]. itens: o que o "from x import a, b" do Python traz. */
export function importsDe(arquivo, texto) {
  const achados = [], linhaDe = (i) => texto.slice(0, i).split('\n').length;
  // Comentário vira espaço, para a linha continuar certa.
  const branco = (m) => m.replace(/[^\n]/g, ' ');
  const t = /\.py$/i.test(arquivo) ? texto.replace(/^\s*#.*$/gm, branco).replace(/("""|''')[\s\S]*?\1/g, branco) : texto.replace(/\/\*[\s\S]*?\*\//g, branco).replace(/^\s*\/\/.*$/gm, branco);
  const varre = (re, f = (m) => ({ nome: m[1] })) => { for (const m of t.matchAll(re)) { const x = f(m); if (x) achados.push({ ...x, linha: linhaDe(m.index + m[0].search(/\S/)) }); } };
  if (JS.test(arquivo)) {
    varre(/(?:^|[;\s}])(?:import|export)\s+(?!type\b[^'"]*\bfrom\b)(?:[^'";()]*?\bfrom\s*)?['"]([^'"\n]+)['"]/g); // só o tipo não é acesso
    varre(/\b(?:require|import)\s*\(\s*['"`]([^'"`$\n]+)['"`]\s*[,)]/g);
  } else if (/\.(java|kt)$/i.test(arquivo)) varre(/^[ \t]*import\s+(?:static\s+)?(\w+(?:\.\w+)*(?:\.\*)?)/gm);
  else if (/\.py$/i.test(arquivo)) {
    varre(/^[ \t]*from\s+(\.*[\w.]*)\s+import\s+(\([^)]*\)|[^\n]+)/gm, (m) => ({ nome: m[1], itens: m[2].replace(/[()]/g, '').split(',').map((x) => x.trim().split(/\s+/)[0]).filter(Boolean) }));
    for (const m of t.matchAll(/^[ \t]*import\s+([\w., \t]+)/gm)) for (const x of m[1].split(',')) achados.push({ nome: x.trim().split(/\s+/)[0], linha: linhaDe(m.index) });
  } else if (/\.go$/i.test(arquivo)) {
    for (const b of t.matchAll(/^import\s*(\([\s\S]*?\)|[^\n]+)/gm)) for (const m of b[1].matchAll(/"([^"\n]+)"/g)) achados.push({ nome: m[1], linha: linhaDe(b.index + b[0].indexOf(b[1]) + m.index) });
  } else if (/\.cs$/i.test(arquivo)) varre(/^[ \t]*(?:global\s+)?using\s+(?:static\s+)?(?:\w+\s*=\s*)?([\w.]+)\s*;/gm);
  else if (/\.php$/i.test(arquivo)) varre(/^[ \t]*use\s+(?:function\s+|const\s+)?\\?([\w\\]+)/gm);
  return achados;
}

// ---------- achar o arquivo que o import aponta ----------

const jsonc = (t) => { try { return JSON.parse(t); } catch { try { return JSON.parse(t.replace(/("(?:[^"\\]|\\.)*")|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m, s) => s ?? '').replace(/,(\s*[}\]])/g, '$1')); } catch { return {}; } } };

/** lista: arquivos do projeto. ler: (arquivo) => texto. Devolve (arquivo, import) => caminhos possíveis no projeto. */
export function resolvedor(lista, ler) {
  const todos = new Set(lista), pastas = new Set();
  for (const f of lista) for (let d = dir(f); d !== '.' && !pastas.has(d); d = dir(d)) pastas.add(d);
  const abrir = (p) => { const base = p.replace(/^\.\//, ''); return [base, base.replace(/\.([cm]?)js(x?)$/, '.$1ts$2')].flatMap((b) => EXT.map((e) => b + e)).find((x) => todos.has(x)) ?? (pastas.has(base) ? `${base}/` : null); };
  const configs = lista.filter((f) => /(^|\/)[tj]sconfig(\.\w+)?\.json$/.test(f)).map((f) => { const o = jsonc(ler(f)).compilerOptions ?? {}; return { pasta: dir(f), base: junta(dir(f), o.baseUrl ?? '.'), temBase: Boolean(o.baseUrl), paths: Object.entries(o.paths ?? {}) }; }).sort((a, b) => b.pasta.length - a.pasta.length);
  const pacotes = lista.filter((f) => /(^|\/)package\.json$/.test(f)).map((f) => ({ nome: jsonc(ler(f)).name, pasta: dir(f) })).filter((p) => p.nome && p.pasta !== '.');
  const modulos = lista.filter((f) => /(^|\/)go\.mod$/.test(f)).map((f) => ({ nome: ler(f).match(/^module\s+(\S+)/m)?.[1], pasta: dir(f) })).filter((m) => m.nome);
  const sobre = (pasta, f) => pasta === '.' || f.startsWith(`${pasta}/`);
  // Sufixo: com.app.repo.Cliente pode estar em qualquer raiz de código. Vale o mais perto de quem importa.
  const porFinal = new Map();
  for (const f of lista) { const n = f.split('/').pop(); if (!porFinal.has(n)) porFinal.set(n, []); porFinal.get(n).push(f); }
  const comum = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return i; };
  const maisPerto = (l, f) => [...l].sort((a, b) => comum(b, f) - comum(a, f) || a.length - b.length)[0];
  const arquivoFinal = (p, f) => maisPerto((porFinal.get(p.split('/').pop()) ?? []).filter((x) => x === p || x.endsWith(`/${p}`)), f);
  const pastaFinal = (p, f) => { const a = maisPerto([...pastas].filter((x) => x === p || x.endsWith(`/${p}`)), f); return a && `${a}/`; };

  return (f, { nome, itens = [] }) => {
    const r = [];
    if (JS.test(f)) {
      const n = nome.split('?')[0];
      if (n.startsWith('.')) r.push(abrir(junta(dir(f), n)));
      else if (n.startsWith('/')) r.push(abrir(n.slice(1)));
      else {
        for (const c of configs.filter((x) => sobre(x.pasta, f))) {
          for (const [k, alvos] of c.paths) { const [a, z] = k.split('*'); if (k === n || (k.includes('*') && n.startsWith(a) && n.endsWith(z ?? ''))) for (const alvo of alvos) r.push(abrir(junta(c.base, alvo.replace('*', n.slice(a.length, n.length - (z ?? '').length))))); }
          if (c.temBase) r.push(abrir(junta(c.base, n)));
        }
        if (!r.some(Boolean) && /^[@~]\//.test(n)) for (let d = dir(f); ; d = dir(d)) { r.push(abrir(junta(d, 'src', n.slice(2))), abrir(junta(d, n.slice(2)))); if (d === '.' || r.some(Boolean)) break; }
        const p = pacotes.find((x) => n === x.nome || n.startsWith(`${x.nome}/`)); if (p) r.push(`${p.pasta}/`, abrir(junta(p.pasta, n.slice(p.nome.length + 1) || '.')));
      }
    } else if (/\.(java|kt)$/i.test(f)) {
      const p = nome.replace(/\.\*$/, '').split('.');
      for (let i = p.length; i > 1 && !r.some(Boolean); i--) { const c = p.slice(0, i).join('/'); r.push(arquivoFinal(`${c}.java`, f), arquivoFinal(`${c}.kt`, f), pastaFinal(c, f)); if (i < p.length - 1) break; }
    } else if (/\.py$/i.test(f)) {
      const pontos = nome.match(/^\.*/)[0].length, resto = nome.slice(pontos).replaceAll('.', '/');
      let base = null; if (pontos) { base = dir(f); for (let i = 1; i < pontos; i++) base = dir(base); }
      const acha = (p) => (base !== null ? [`${p}.py`, `${p}/__init__.py`].map((x) => junta(base, x)).find((x) => todos.has(x)) : arquivoFinal(`${p}.py`, f) ?? (p.includes('/') || pastas.has(p) ? pastaFinal(p, f) : null));
      if (resto) r.push(acha(resto)); for (const i of itens) r.push(acha(resto ? `${resto}/${i}` : i));
    } else if (/\.go$/i.test(f)) for (const m of modulos) if (nome === m.nome || nome.startsWith(`${m.nome}/`)) r.push(`${junta(m.pasta, nome.slice(m.nome.length + 1) || '.')}/`);
    return [...new Set(r.filter(Boolean))];
  };
}

// ---------- regras ----------

export function lerRegras(texto, adrs) {
  const erros = [], lista = (v) => Array.isArray(v) && v.length && v.every((x) => typeof x === 'string' && x.trim());
  let regras;
  try { regras = JSON.parse(texto).regras; } catch { return { regras: [], erros: ['não é um JSON válido'] }; }
  if (!Array.isArray(regras)) return { regras: [], erros: ['falta a lista "regras"'] };
  regras.forEach((r, i) => {
    const n = r?.adr || `regra ${i + 1}`;
    if (!/^ADR-\d+$/.test(r?.adr ?? '')) erros.push(`${n}: "adr" é o número da decisão, como "ADR-0003"`);
    else if (!adrs.some((a) => new RegExp(`^(ADR-)?0*${Number(r.adr.slice(4))}(\\D|$)`, 'i').test(a))) erros.push(`${n}: não achei essa ADR na pasta`);
    if (!r?.porque) erros.push(`${n}: falta "porque", em uma frase`);
    if (!lista(r?.de)) erros.push(`${n}: "de" é a lista de pastas a que a regra se aplica`); else if (r.de.some((x) => !x.endsWith('/'))) erros.push(`${n}: em "de", termine a pasta com /`);
    if (!lista(r?.naoPode)) erros.push(`${n}: "naoPode" é a lista do que elas não podem importar`);
  });
  return { regras: erros.length ? [] : regras, erros };
}

const doPacote = (nome, item) => nome === item || (nome.startsWith(item) && /[./\\]/.test(nome[item.length]));
export function furosDe(f, texto, regras, resolver) {
  const minhas = regras.filter((r) => r.de.some((p) => f.startsWith(p)) && !(r.exceto ?? []).some((p) => f.startsWith(p) || f === p));
  if (!minhas.length) return [];
  const vistos = new Set();
  return importsDe(f, texto).flatMap((imp) => {
    const alvos = resolver(f, imp);
    return minhas.flatMap((r) => {
      const bateu = r.naoPode.find((x) => (x.endsWith('/') ? alvos.some((a) => a.startsWith(x)) : doPacote(imp.nome, x)));
      const chave = bateu && `${r.adr} ${bateu} ${imp.nome}`;
      if (!bateu || vistos.has(chave)) return [];
      vistos.add(chave);
      return [{ arquivo: f, linha: imp.linha, importa: imp.nome, item: bateu, regra: r, chave }];
    });
  });
}

// ---------- linha de comando ----------

function principal() {
  const cfg = existsSync('quality/gate.config.json') ? JSON.parse(readFileSync('quality/gate.config.json', 'utf8')).intencao ?? {} : {};
  const pasta = [...(cfg.pastasDocs ?? []), 'docs/adr'].find((p) => existsSync(`${p}/regras.json`)), tudo = process.argv.includes('--tudo');
  if (!pasta) { console.log('Arquitetura: nenhuma regra definida.'); return; }
  const onde = `${pasta}/regras.json`, { regras, erros } = lerRegras(readFileSync(onde, 'utf8'), readdirSync(pasta));
  if (erros.length) { for (const e of erros) console.log(`::error file=${onde}::Arquitetura: ${e}`); process.exitCode = 1; return; }
  const git = (...a) => execFileSync('git', ['-c', 'core.quotepath=off', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 << 20 });
  const lista = [...new Set(git('ls-files', '--cached', '--others', '--exclude-standard').split('\n'))].filter((f) => f && existsSync(f)), ler = (f) => readFileSync(f, 'utf8');
  const resolver = resolvedor(lista, ler), furos = lista.filter((f) => LE.test(f)).flatMap((f) => (regras.some((r) => r.de.some((p) => f.startsWith(p))) ? furosDe(f, ler(f), regras, resolver) : []));

  // Só reprova o que é novo: arquivo que o PR não tocou tem furo antigo; no que ele tocou, compara com a versão da base.
  const antes = new Map();
  if (!tudo) {
    const base = git('merge-base', process.env.BASE || `origin/${process.env.QG_DEFAULT_BRANCH || 'main'}`, 'HEAD').trim();
    for (const l of git('diff', '--name-status', '-M', base).split('\n').filter(Boolean)) { const [s, a, b] = l.split('\t'); antes.set(b ?? a, s[0] === 'A' ? null : a); }
    for (const f of git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean)) antes.set(f, null);
    antes.lerBase = (f) => git('show', `${base}:${f}`);
  }
  const chavesAntigas = new Map();
  const eNovo = (x) => {
    if (tudo || !antes.has(x.arquivo)) return false;
    const velho = antes.get(x.arquivo);
    if (!velho) return true;
    if (!chavesAntigas.has(x.arquivo)) chavesAntigas.set(x.arquivo, new Set(furosDe(x.arquivo, antes.lerBase(velho), regras, resolver).map((y) => y.chave)));
    return !chavesAntigas.get(x.arquivo).has(x.chave);
  };
  const novos = furos.filter(eNovo), antigos = furos.length - novos.length;
  const limpa = (t) => String(t).replace(/[\r\n]+/g, ' ').replaceAll('::', ': :'), prop = (t) => limpa(t).replaceAll('%', '%25').replaceAll(',', '%2C').replaceAll(':', '%3A'), celula = (t) => limpa(t).replaceAll('|', '/').replace(/[<>`@]/g, '');
  for (const p of regras.flatMap((r) => r.de.filter((d) => !lista.some((f) => f.startsWith(d))).map((d) => `${r.adr}: a pasta ${d} não tem arquivo; a regra não protege nada ali`))) console.log(`::warning file=${onde}::Arquitetura: ${p}`);
  if (tudo) { for (const x of furos) console.log(`${x.arquivo}:${x.linha} importa ${x.importa} (${x.regra.adr})`); console.log(`${furos.length} ponto(s) que hoje furam as regras.`); return; }
  for (const x of novos) console.log(`::error file=${prop(x.arquivo)},line=${x.linha}::Arquitetura: ${limpa(x.arquivo)} importa ${limpa(x.importa)}, e a ${x.regra.adr} não deixa: ${limpa(x.regra.porque)}`);
  console.log(novos.length ? `\n${novos.length} import(s) novo(s) contra a arquitetura. Siga a ADR; se ela não serve mais, mude a decisão numa RFC, não a regra.` : `Arquitetura: ${regras.length} regra(s), nada novo contra elas.${antigos ? ` ${antigos} ponto(s) antigo(s) continuam lá.` : ''}`);
  if (novos.length && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Arquitetura\n\n| Onde | Importa | Decisão | Por quê |\n| --- | --- | --- | --- |\n${novos.map((x) => `| ${celula(x.arquivo)}:${x.linha} | ${celula(x.importa)} | ${x.regra.adr} | ${celula(x.regra.porque)} |`).join('\n')}\n`);
  if (novos.length) process.exitCode = 1;
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) principal();
