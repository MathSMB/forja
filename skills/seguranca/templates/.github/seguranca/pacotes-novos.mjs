// .github/seguranca/pacotes-novos.mjs
// Confere os pacotes que o PR adiciona ao package-lock.json. É aqui que um pacote malicioso entra:
// um nome parecido com o de um pacote conhecido, uma versão recém-publicada por quem roubou a conta
// do autor, ou um script que roda sozinho na instalação.
//
// Reprova:
//   - pacote novo com script de instalação (preinstall, install, postinstall), fora da lista permitida;
//   - versão publicada há menos de "idadeMinimaDias" (padrão 3): versões sequestradas costumam ser
//     descobertas e retiradas do npm nos primeiros dias.
// Avisa:
//   - pacote criado há menos de 30 dias;
//   - nome a uma letra de distância de um pacote que o projeto já usa (lodash e lodahs).
//
// A lista permitida fica em .github/seguranca/pacotes-permitidos.json, que só um humano altera.
// Uso no CI: node .github/seguranca/pacotes-novos.mjs <branch-principal> [package-lock.json ...]
//
// Instalado pela skill seguranca. Arquivo protegido: mudanças passam por revisão humana.
import { readFileSync, writeFileSync, appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const BRANCH = process.argv[2] ?? 'main';
const LOCKS = (process.argv.length > 3 ? process.argv.slice(3) : ['package-lock.json']).map((l) => l.replace(/^\.\//, ''));
const PERMITIDOS = '.github/seguranca/pacotes-permitidos.json';
const LIMITE_CONSULTAS = 60;

const cfg = existsSync(PERMITIDOS) ? JSON.parse(readFileSync(PERMITIDOS, 'utf8')) : {};
const comScriptPermitido = new Set(cfg.scriptsDeInstalacao ?? []);
const idadeMinimaDias = cfg.idadeMinimaDias ?? 3;

function pacotes(lock) {
  const mapa = new Map();
  for (const [caminho, p] of Object.entries(lock.packages ?? {})) {
    if (!caminho || p.link) continue;
    const nome = p.name ?? caminho.split('node_modules/').pop();
    mapa.set(`${nome}@${p.version}`, { nome, versao: p.version, script: Boolean(p.hasInstallScript) });
  }
  return mapa;
}

function distancia(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // letras trocadas de lugar (lodash e lodahs) contam como um erro só
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}

const existentes = LOCKS.filter((l) => existsSync(l));
if (!existentes.length) {
  console.log(`Sem ${LOCKS.join(', ')}: nada a conferir.`);
  process.exit(0);
}
const naBase = (l) => { try { return JSON.parse(execFileSync('git', ['show', `origin/${BRANCH}:${l}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 256 << 20 })); } catch { return null; } };
const bases = existentes.map(naBase);
if (bases.every((b) => !b)) {
  console.log(`A branch ${BRANCH} ainda não tem ${existentes.join(', ')}: conferência pulada (primeira instalação).`);
  process.exit(0);
}

// Todas as pastas juntas: pacote que o projeto já usa numa pasta não é novo na outra.
const antes = new Map(bases.filter(Boolean).flatMap((b) => [...pacotes(b)]));
const depois = new Map(existentes.flatMap((l) => [...pacotes(JSON.parse(readFileSync(l, 'utf8')))]));
const nomesAntes = new Set([...antes.values()].map((p) => p.nome));
const novos = [...depois.entries()].filter(([k]) => !antes.has(k)).map(([, p]) => p);

const erros = [];
const avisos = [];
const linhas = [];
const agora = Date.now();
const dias = (iso) => (agora - Date.parse(iso)) / 86_400_000;

if (novos.length > LIMITE_CONSULTAS)
  avisos.push(`O PR traz ${novos.length} pacotes novos; só os ${LIMITE_CONSULTAS} primeiros foram consultados no registro.`);

for (const [i, p] of novos.entries()) {
  const marcas = [];
  if (p.script && !comScriptPermitido.has(p.nome)) {
    erros.push(`${p.nome}@${p.versao} tem script de instalação. Se for legítimo, um humano inclui em ${PERMITIDOS}.`);
    marcas.push('script de instalação');
  }
  if (!nomesAntes.has(p.nome)) {
    const parecido = [...nomesAntes].find((n) => distancia(n, p.nome) === 1);
    if (parecido) {
      avisos.push(`${p.nome} tem o nome a uma letra de ${parecido}, que o projeto já usa. Confira se não é imitação.`);
      marcas.push(`parecido com ${parecido}`);
    }
  }
  if (i < LIMITE_CONSULTAS) {
    try {
      const r = await fetch(`https://registry.npmjs.org/${p.nome.replace('/', '%2F')}`);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const tempo = (await r.json()).time ?? {};
      if (tempo[p.versao] && dias(tempo[p.versao]) < idadeMinimaDias) {
        erros.push(`${p.nome}@${p.versao} foi publicada há menos de ${idadeMinimaDias} dias. Espere ou use a versão anterior.`);
        marcas.push('versão recém-publicada');
      }
      if (tempo.created && dias(tempo.created) < 30) {
        avisos.push(`${p.nome} existe há menos de 30 dias no npm.`);
        marcas.push('pacote novo no npm');
      }
    } catch (e) {
      avisos.push(`Não consegui consultar ${p.nome} no registro (${e.message}).`);
    }
  }
  linhas.push(`| ${p.nome} | ${p.versao} | ${marcas.join(', ') || 'ok'} |`);
}

const relatorio = [
  '### Pacotes novos no PR',
  '',
  novos.length ? '| Pacote | Versão | Atenção |\n| --- | --- | --- |\n' + linhas.join('\n') : 'Nenhum pacote novo.',
  '',
  ...erros.map((e) => `- ❌ ${e}`),
  ...avisos.map((a) => `- ⚠️ ${a}`),
].join('\n');

mkdirSync('reports', { recursive: true });
writeFileSync('reports/pacotes-novos.md', relatorio + '\n');
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, relatorio + '\n');
console.log(relatorio);
for (const a of avisos) console.log(`::warning::${a}`);
for (const e of erros) console.log(`::error::${e}`);
process.exit(erros.length ? 1 : 0);
