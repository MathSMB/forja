// tests/authz/rotas-protegidas.test.ts
// Toda rota da API exige login. A única forma de uma rota ficar aberta
// é estar na lista ROTAS_PUBLICAS abaixo, e este arquivo é protegido:
// só um humano consegue mudar essa lista.
//
// Modelo para Express + supertest. A skill seguranca adapta a função
// listarRotas() e a importação do app para o framework do projeto.
import request from 'supertest';
import { app } from '__APP_IMPORT_PATH__';

const ROTAS_PUBLICAS = new Set<string>([
  __ROTAS_PUBLICAS__
]);

type Rota = { metodo: string; caminho: string };

// Express 4: percorre a pilha de rotas do app. Troque esta função em outros frameworks.
function listarRotas(): Rota[] {
  const rotas: Rota[] = [];
  const percorrer = (pilha: any[], prefixo = '') => {
    for (const camada of pilha) {
      if (camada.route) {
        for (const metodo of Object.keys(camada.route.methods)) {
          rotas.push({ metodo: metodo.toUpperCase(), caminho: prefixo + camada.route.path });
        }
      } else if (camada.name === 'router' && camada.handle?.stack) {
        const base = camada.regexp?.source
          ?.replace('^\\', '')
          .replace('\\/?(?=\\/|$)', '')
          .replace(/\\\//g, '/') ?? '';
        percorrer(camada.handle.stack, prefixo + base);
      }
    }
  };
  percorrer((app as any)._router?.stack ?? []);
  return rotas;
}

// Troca parâmetros como :id por um valor qualquer, para a rota responder.
const caminhoDeExemplo = (caminho: string) => caminho.replace(/:[^/]+/g, '1');

describe('toda rota exige login', () => {
  const rotas = listarRotas();

  it('encontrou rotas para testar', () => {
    expect(rotas.length).toBeGreaterThan(0);
  });

  for (const { metodo, caminho } of rotas) {
    const nome = `${metodo} ${caminho}`;
    if (ROTAS_PUBLICAS.has(nome)) continue;

    it(`${nome} recusa acesso sem token`, async () => {
      const chamada = (request(app) as any)[metodo.toLowerCase()](caminhoDeExemplo(caminho));
      const resposta = await chamada;
      expect([401, 403]).toContain(resposta.status);
    });
  }
});
