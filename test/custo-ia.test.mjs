import assert from "node:assert/strict";
import { test } from "node:test";
import * as custo from "../skills/orquestrar-ias/scripts/custo.mjs";
import { lerCusto, resumoCusto } from "../skills/observabilidade/templates/repo/observabilidade/custo-ia.mjs";

const chamada = (o) => ({ em: "2026-12-20T00:00:00Z", branch: "feat/x", tarefa: "t1", papel: "codigo", provedor: "anthropic", modelo: "claude-opus-5-5", modo: "cli", ...o });

test("preço: modelo base, sufixo de esforço, data e prompt longo", () => {
  assert.equal(custo.modeloBase("gemini-4-neon-high"), "gemini-4-neon");
  assert.equal(custo.modeloBase("modelo-que-nao-existe"), null);
  // 1M de entrada + 1M de saída no Opus 5.5 = 4 + 20
  assert.equal(custo.custoUsd("claude-opus-5-5", { entrada: 1e6, saida: 1e6 }), 24);
  // Gemini 3.8 Flash dobra em 1/1/2027
  assert.equal(custo.custoUsd("gemini-3.8-flash", { entrada: 1e6 }, { em: "2026-12-31" }), 0.75);
  assert.equal(custo.custoUsd("gemini-3.8-flash", { entrada: 1e6 }, { em: "2027-01-02" }), 1.5);
  // GPT acima de 272 mil tokens de prompt numa requisição só
  assert.equal(custo.custoUsd("gpt-6.3-astra", { entrada: 300000 }, { porRequisicao: true }), 4.8);
  assert.equal(custo.custoUsd("gpt-6.3-astra", { entrada: 300000 }), 2.4);
  assert.equal(custo.custoUsd("gemini-4-argon", { entrada: 1000 }), null);
});

test("lê o uso de cada CLI", () => {
  assert.deepEqual(custo.usoCodexJsonl('{"type":"turn.completed","usage":{"input_tokens":100,"cached_input_tokens":40,"output_tokens":7}}'),
    { entrada: 60, cache_leitura: 40, cache_escrita: 0, saida: 7 });
  assert.deepEqual(custo.usoGoogleCli({ usage: { input_tokens: 100, cache_read_tokens: 30, output_tokens: 5, thinking_tokens: 5 } }),
    { entrada: 70, cache_leitura: 30, cache_escrita: 0, saida: 10 });
  const c = custo.usoClaudeCli({ total_cost_usd: 0.5, modelUsage: { "claude-opus-5-5": { inputTokens: 1, outputTokens: 2, cacheReadInputTokens: 3, cacheCreationInputTokens: 4 } } });
  assert.equal(c.usd, 0.5);
  assert.deepEqual(c.uso, { entrada: 1, cache_leitura: 3, cache_escrita: 4, saida: 2 });
});

test("o bloco do PR vai e volta, e o painel soma aceitos e descartados", () => {
  const res = custo.resumir([chamada({ usd: 1, uso: { entrada: 10, saida: 10 } }), chamada({ provedor: "openai", modelo: "gpt-6.3-astra", papel: "revisao", tarefa: "t2", usd: 0.5, uso: { entrada: 5 } })]);
  const corpo = custo.corpoComBloco("Descrição do PR", custo.bloco(res));
  assert.equal(lerCusto(corpo).total_usd, 1.5);
  assert.doesNotMatch(corpo.split("<!-- forja-custo-ia {")[1].split(" -->")[0], /[<>]/);
  // trocar o bloco não duplica
  const de_novo = custo.corpoComBloco(corpo, custo.bloco({ ...res, total_usd: 2 }));
  assert.equal(de_novo.split("forja-custo-ia:inicio").length, 2);
  assert.equal(lerCusto(de_novo).total_usd, 2);

  const aceito = { number: 1, title: "a", html_url: "#", body: corpo };
  const descartado = { number: 2, title: "b", html_url: "#", body: custo.bloco({ ...res, total_usd: 0.5, por_ia: [], tarefas: [] }) };
  const semBloco = { number: 3, title: "c", html_url: "#", body: "nada" };
  const r = resumoCusto([aceito, semBloco], [descartado]);
  assert.equal(r.totalUsd, 2);
  assert.equal(r.descartadosUsd, 0.5);
  assert.equal(r.porPrAceitoUsd, 2);
  assert.equal(r.porProvedor.anthropic, 1);
  assert.deepEqual(r.porPapel.map((p) => p.papel), ["codigo", "revisao"]);
  assert.equal(resumoCusto([semBloco], []), null);
});
