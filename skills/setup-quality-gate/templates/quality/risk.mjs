// quality/risk.mjs
// Diz se um PR é de baixo, médio ou alto risco, olhando só os arquivos alterados.
//
// Uso: na entrada padrão, uma linha por arquivo no formato "status<TAB>caminho"
// (status como o GitHub devolve: added, modified, removed, renamed...). Uma linha só
// com o caminho também vale e conta como "modified". Argumento: total de linhas alteradas.
//
//   gh api repos/$GH_REPO/pulls/12/files --paginate --jq '.[] | "\(.status)\t\(.filename)"' \
//     | node quality/risk.mjs 250
//
// Saída: baixo | medio | alto
//
// Com --humano no lugar do número, imprime os arquivos que pedem o olho de uma pessoa, seja qual for o
// risco ("precisaHumano" no config): componente novo do design system, imagem de referência das telas.
// O robô de merge põe a label precisa-humano quando a lista não é vazia.
//
// Regras:
//   1. Pastas de "apenasAdicao" (ex.: tests/regression/): arquivo NOVO é baixo risco;
//      alterar ou apagar um que já existe é alto risco.
//   2. "excecoes": arquivo já existente que pode ser alterado como baixo risco dentro de uma pasta
//      de nível maior (ex.: marcar tarefas prontas no tasks.md de uma spec). Aceita * num nível de pasta.
//   3. Os demais arquivos recebem o nível da primeira lista que casar: alto, depois médio,
//      depois baixo. Arquivo que não casa com nenhuma lista conta como médio (na dúvida, sobe).
//      Migração de banco é sempre alto, esteja ou não na lista.
//   4. O PR fica com o nível do arquivo mais arriscado.
//   5. Um PR de baixo risco com mais linhas que "limiteLinhas" sobe para médio.
//
// Um item que termina com "/" casa com a pasta inteira; os outros casam com o caminho exato.
//
// Arquivo protegido: mudanças passam por revisão humana.
import { readFileSync } from 'node:fs';
import { ehMigracao } from './migracoes.mjs';

const NOMES = ['baixo', 'medio', 'alto'];
const cfg = JSON.parse(readFileSync('quality/risk-paths.json', 'utf8'));
const apenasAdicao = cfg.apenasAdicao ?? [];
const excecoes = (cfg.excecoes ?? []).map((x) =>
  new RegExp(`^${x.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`));
const soHumano = process.argv[2] === '--humano';
const linhas = soHumano ? 0 : Number(process.argv[2] ?? 0);

const arquivos = readFileSync(0, 'utf8')
  .split('\n')
  .map((s) => s.trim())
  .filter(Boolean)
  .map((linha) => {
    const [a, b] = linha.split('\t');
    return b === undefined ? { status: 'modified', caminho: a } : { status: a, caminho: b };
  });

const casa = (caminho, item) => (item.endsWith('/') ? caminho.startsWith(item) : caminho === item);

function nivelDoArquivo({ status, caminho }) {
  if (apenasAdicao.some((item) => casa(caminho, item))) return status === 'added' ? 0 : 2;
  if (status === 'modified' && excecoes.some((re) => re.test(caminho))) return 0;
  if (ehMigracao(caminho)) return 2; // migração de banco: difícil de desfazer, em qualquer pasta
  if (cfg.alto.some((item) => casa(caminho, item))) return 2;
  if (cfg.medio.some((item) => casa(caminho, item))) return 1;
  if (cfg.baixo.some((item) => casa(caminho, item))) return 0;
  return 1;
}

if (soHumano) {
  const { arquivoNovo = [], qualquerMudanca = [] } = cfg.precisaHumano ?? {};
  // renamed conta como novo: mover um componente para a pasta também é criar um componente lá
  const pede = ({ status, caminho }) =>
    qualquerMudanca.some((i) => casa(caminho, i)) || (['added', 'renamed', 'copied'].includes(status) && arquivoNovo.some((i) => casa(caminho, i)));
  const lista = arquivos.filter(pede).map((a) => a.caminho);
  if (lista.length) console.log(lista.join('\n'));
  process.exit(0);
}

let nivel = Math.max(0, ...arquivos.map(nivelDoArquivo));
if (nivel === 0 && linhas > (cfg.limiteLinhas ?? 300)) nivel = 1;

if (process.env.QG_RISK_DEBUG) {
  for (const a of arquivos) console.error(`${NOMES[nivelDoArquivo(a)]}\t${a.status}\t${a.caminho}`);
}
console.log(NOMES[nivel]);
