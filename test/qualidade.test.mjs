import assert from "node:assert/strict";
import { test } from "node:test";
import * as custo from "../skills/orquestrar-ias/scripts/custo.mjs";
import {
  achadosDoPr,
  idDoArquivo,
  idsDecisao,
  indiceRfc,
  lerCabecalho,
  placarIa,
  quemFez,
  refsPr,
} from "../skills/observabilidade/templates/repo/observabilidade/qualidade.mjs";

const pr = (o) => ({ title: "feat: x", body: "", labels: [], created_at: "2026-11-01T00:00:00Z", merged_at: "2026-11-02T00:00:00Z", ...o });

test("acha RFC/ADR e PRs citados", () => {
  assert.deepEqual(idsDecisao("Segue a RFC-0003 e o adr 12; ver docs/rfc/RFC-0003-busca.md"), ["RFC-3", "ADR-12"]);
  assert.deepEqual(idsDecisao("RFC/ADR: n/a"), []);
  assert.equal(idDoArquivo("docs/rfc", "RFC-0004-busca"), "RFC-4");
  assert.equal(idDoArquivo("docs/adr", "0007-fila-de-emails"), "ADR-7");
  assert.equal(idDoArquivo("docs/adr", "leia-me"), null);
  assert.deepEqual(refsPr("Reverts dono/repo#12 e corrige https://github.com/x/y/pull/15"), [12, 15]);
});

test("lê prazo previsto e status do cabeçalho da RFC", () => {
  assert.deepEqual(lerCabecalho("**Status:** Aprovada\n**Prazo previsto:** 2 semanas\n"), { previstoDias: 14, status: "Aprovada" });
  assert.deepEqual(lerCabecalho("| Prazo previsto | 10 dias |\n| Status | Em revisão |"), { previstoDias: 10, status: "Em revisão" });
  assert.equal(lerCabecalho("sem cabeçalho").previstoDias, null);
});

test("índice por RFC: bugs, incidentes, mudança de plano e atraso", () => {
  const prs = [
    pr({ number: 1, body: "Implementa RFC-3", created_at: "2026-11-01T00:00:00Z", merged_at: "2026-11-05T00:00:00Z" }),
    pr({ number: 2, body: "Parte 2 da RFC-0003", created_at: "2026-11-03T00:00:00Z", merged_at: "2026-11-21T00:00:00Z" }),
    pr({ number: 3, body: "ADR-7" }),
    pr({ number: 4, title: "fix(busca): filtro errado", body: "Corrige o que entrou em #1" }),
    pr({ number: 5, title: 'Revert "feat: parte 2"', body: "Reverts dono/repo#2" }),
  ];
  const incidentes = [{ number: 90, title: "Erro 5xx na busca", body: "Começou depois do #2" }];
  const arquivos = {
    "RFC-3": { nome: "RFC-0003-busca", url: "#", previstoDias: 10, status: "Aprovada", commits: ["2026-10-20T00:00:00Z", "2026-11-04T00:00:00Z"] },
  };
  const r = indiceRfc({ prs, incidentes, arquivos });
  const rfc = r.rfcs.find((x) => x.id === "RFC-3");
  assert.equal(rfc.prs, 2);
  assert.equal(rfc.bugs, 2); // o fix que cita #1 e o revert do #2
  assert.equal(rfc.incidentes, 1);
  assert.equal(rfc.mudancasPlano, 1); // só o commit depois do primeiro PR
  assert.equal(rfc.realDias, 20);
  assert.equal(rfc.desvioPct, 100);
  // 100 - 2*10 (bugs) - 25 (incidente) - 5 (plano) - 20 (atraso de 100%)
  assert.equal(rfc.nota, 30);
  const adr = r.rfcs.find((x) => x.id === "ADR-7");
  assert.equal(adr.nota, 100);
  assert.equal(r.rfcs[0].id, "RFC-3"); // pior primeiro
  assert.equal(r.notaMedia, 65);
});

test("quem fez: bloco de custo, ramo, autor e assinatura", () => {
  const res = custo.resumir([
    { tarefa: "t1", papel: "codigo", provedor: "openai", modelo: "gpt-6.3-astra", usd: 1, uso: {} },
    { tarefa: "t2", papel: "revisao", provedor: "anthropic", modelo: "claude-opus-5-5", usd: 3, uso: {}, achados: { alto: 1, medio: 2, baixo: 0 }, autor: "openai" },
  ]);
  const corpo = custo.bloco(res);
  assert.equal(quemFez({ head: { ref: "claude/x" }, body: corpo }), "Codex"); // o bloco vence o ramo
  assert.equal(quemFez({ head: { ref: "claude/x" }, body: "" }), "Claude");
  assert.equal(quemFez({ head: { ref: "feat/x" }, user: { login: "copilot-swe-agent[bot]" } }), "Copilot");
  assert.equal(quemFez({ head: { ref: "feat/x" }, body: "Co-Authored-By: Claude" }), "Claude");
  assert.equal(quemFez({ head: { ref: "feat/x" }, body: "" }), "Outra IA");
  assert.deepEqual(achadosDoPr(corpo), { alto: 1, medio: 2, baixo: 0, rodadas: 1 });
  assert.match(corpo, /Revisão cruzada: 1 rodada/);
});

test("lê a linha de achados da revisão", () => {
  assert.deepEqual(custo.lerAchados("## Resultado\n...\nAchados: alto=1 medio=0 baixo=3"), { alto: 1, medio: 0, baixo: 3 });
  assert.deepEqual(custo.lerAchados("**Achados:** alto = 0, médio = 2, baixo = 1"), { alto: 0, medio: 2, baixo: 1 });
  assert.equal(custo.lerAchados("sem contagem"), null);
});

test("placar por IA: aceitação, retrabalho, pedidos de mudança e nota", () => {
  const d = (number, ref, body = "") => ({ number, title: "feat", head: { ref }, user: { login: "x" }, body });
  const mergeados = [d(1, "claude/a"), d(2, "claude/b"), d(3, "claude/c"), d(4, "claude/d"), d(5, "codex/a")];
  const descartados = [d(6, "claude/e"), d(7, "codex/b"), d(8, "codex/c")];
  const correcoes = [{ title: "fix: corrige #2", body: "" }, { title: 'Revert "feat"', body: "Reverts dono/repo#3" }];
  const r = placarIa({ mergeados, descartados, correcoes, pedidosMudanca: new Map([[1, 2], [2, 0]]) });
  const claude = r.ias.find((x) => x.nome === "Claude");
  assert.equal(claude.aceitacaoPct, 80);
  assert.equal(claude.retrabalho, 2);
  assert.equal(claude.retrabalhoPct, 50);
  assert.equal(claude.revertidos, 1);
  assert.equal(claude.pedidosMudancaPorPr, 0.5);
  assert.equal(claude.nota, 65); // 50% de 0,8 + 50% de 0,5
  const codex = r.ias.find((x) => x.nome === "Codex");
  assert.equal(codex.nota, 67); // 1 de 3 aceito, sem retrabalho
  const pouco = placarIa({ mergeados: [d(1, "claude/a")], descartados: [] });
  assert.equal(pouco.ias[0].nota, null); // amostra pequena
});
