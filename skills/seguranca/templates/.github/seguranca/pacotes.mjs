// .github/seguranca/pacotes.mjs
// Acha onde o projeto guarda as dependências e lê o resultado do OSV-Scanner.
//
//   node pacotes.mjs achar            pastas com package-lock.json e arquivos que o OSV lê; em $GITHUB_OUTPUT
//   node pacotes.mjs osv <arquivo>    reprova pacote malicioso, e vulnerabilidade crítica fora do npm
//
// O npm tem a auditoria dele no workflow. As outras stacks (Maven, Gradle, Python, Go) são julgadas aqui.
//
// Instalado pela skill seguranca. Arquivo protegido: mudanças passam por revisão humana.
import { appendFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname } from 'node:path';

const OSV = /(^|\/)(package-lock\.json|pom\.xml|gradle\.lockfile|requirements\.txt|poetry\.lock|uv\.lock|go\.mod|pnpm-lock\.yaml|yarn\.lock)$/;
const FORA = /(^|\/)(node_modules|\.claude|\.agents|vendor)\//;

export function achar(arquivos) {
  const meus = arquivos.filter((f) => f && !FORA.test(f)), pasta = (f) => dirname(f);
  const npm = meus.filter((f) => /(^|\/)package-lock\.json$/.test(f)).map(pasta).sort();
  const gradle = meus.filter((f) => /(^|\/)build\.gradle(\.kts)?$/.test(f)).map(pasta);
  const semLock = gradle.filter((p) => !meus.some((f) => /gradle\.lockfile$/.test(f) && pasta(f) === p));
  return { npm, osv: meus.filter((f) => OSV.test(f)).sort(), java: gradle.length > 0 || meus.some((f) => /(^|\/)pom\.xml$/.test(f)), semLock };
}

export function julgar(dados) {
  const erros = [], avisos = [];
  for (const p of (dados.results ?? []).flatMap((r) => r.packages ?? [])) {
    const nome = `${p.package?.name}@${p.package?.version}`;
    for (const v of p.vulnerabilities ?? []) if (/^MAL-/.test(v.id)) erros.push(`${nome} é malicioso (${v.id}). Remova, troque as credenciais da máquina que instalou e avise o time.`);
    if (p.package?.ecosystem === 'npm') continue;
    for (const g of p.groups ?? []) {
      const nota = Number(g.max_severity);
      if (nota >= 9) erros.push(`${nome} tem vulnerabilidade crítica (${g.ids?.[0]}, nota ${nota}).`);
      else if (nota >= 7) avisos.push(`${nome} tem vulnerabilidade alta (${g.ids?.[0]}, nota ${nota}).`);
    }
  }
  return { erros: [...new Set(erros)], avisos: [...new Set(avisos)] };
}

const [, eu, cmd, arquivo] = process.argv;
if (eu?.endsWith('pacotes.mjs') && cmd === 'achar') {
  const r = achar(execFileSync('git', ['-c', 'core.quotepath=off', 'ls-files'], { encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n'));
  const saida = `npm<<FIM\n${r.npm.join('\n')}\nFIM\nosv<<FIM\n${r.osv.join('\n')}\nFIM\njava=${r.java}\n`;
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, saida);
  console.log(saida);
  if (!r.osv.length) console.log('::warning::Não achei arquivo de dependências que o OSV leia: pacotes maliciosos e vulneráveis não são conferidos.');
  for (const p of r.semLock) console.log(`::warning::${p}: Gradle sem gradle.lockfile. Ligue o dependency locking, senão as dependências desta pasta não são conferidas.`);
} else if (eu?.endsWith('pacotes.mjs') && cmd === 'osv') {
  const { erros, avisos } = julgar(JSON.parse(readFileSync(arquivo, 'utf8')));
  for (const a of avisos) console.log(`::warning::${a}`);
  for (const e of erros) console.log(`::error::${e}`);
  if (!erros.length) console.log('Nenhum pacote malicioso conhecido nem vulnerabilidade crítica fora do npm.');
  process.exitCode = erros.length ? 1 : 0;
}
