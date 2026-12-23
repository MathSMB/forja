// Métricas entre as etapas do deploy (deploy/saude.sh --metricas).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const pular = { skip: process.platform === "win32" || spawnSync("jq", ["--version"]).status !== 0 };
function rodar(metricas, prom, extra = {}) {
  const d = mkdtempSync(join(tmpdir(), "forja-metricas-"));
  cpSync(resolve("skills/deploy/templates/repo/deploy"), d, { recursive: true });
  const cfg = JSON.parse(readFileSync(join(d, "config.json"), "utf8"));
  Object.assign(cfg, { metricas, saude: { caminho: "/s", tentativas: 1, limite_tentativas: 1, intervalo_segundos: 0 } });
  writeFileSync(join(d, "config.json"), JSON.stringify(cfg));
  writeFileSync(join(d, "codigo"), "200"); writeFileSync(join(d, "prom"), prom); writeFileSync(join(d, "log"), "");
  const env = { ...process.env, PATH: `${resolve("test/falsos")}:${process.env.PATH}`, FAKE_CURL_CODIGO: join(d, "codigo"),
    FAKE_PROM: join(d, "prom"), FAKE_PROM_LOG: join(d, "log"), PROMETHEUS_URL: "https://prom.test", ...extra };
  delete env.GITHUB_STEP_SUMMARY;
  const r = spawnSync("bash", [join(d, "saude.sh"), "https://app.test", "--metricas"], { env, encoding: "utf8" });
  return { codigo: r.status, texto: r.stdout + r.stderr, log: readFileSync(join(d, "log"), "utf8") };
}
const c = (nome, extra) => ({ nome, consulta: `conta_${nome}`, ...extra });

test("cada consulta tem o seu limite; uma ruim reprova a etapa", pular, () => {
  const lista = { consultas: [c("erro", { limite: 0.02 }), c("p99", { limite: 1 })] };
  assert.equal(rodar(lista, "conta_erro=0.01\nconta_p99=0.4\n").codigo, 0);
  const r = rodar(lista, "conta_erro=0.01\nconta_p99=1.7\n");
  assert.notEqual(r.codigo, 0);
  assert.match(r.texto, /p99: 1\.7 > 1/);
});

test("formato antigo continua valendo", pular, () => {
  const antigo = { consulta: "conta_antiga", limite: 0.02 };
  assert.equal(rodar(antigo, "conta_antiga=0.01\n").codigo, 0);
  assert.notEqual(rodar(antigo, "conta_antiga=5e-2\n").codigo, 0);
});

test("sem dados ou NaN não conta como zero: avisa ou falha, conforme o config", pular, () => {
  for (const v of ["", "NaN"]) {
    const r = rodar({ consultas: [c("p99", { limite: 1 })] }, `conta_p99=${v}\n`);
    assert.equal(r.codigo, 0); assert.match(r.texto, /::warning::p99: o Prometheus não devolveu número/);
    assert.notEqual(rodar({ sem_dados: "falhar", consultas: [c("p99", { limite: 1 })] }, `conta_p99=${v}\n`).codigo, 0);
  }
});

test("compara com a versão anterior, pela label ou pelo valor de antes do deploy", pular, () => {
  const porLabel = { consultas: [{ nome: "p99", consulta: 'x{versao="{{versao}}"}', piora_max: 1.5 }] };
  const v = { DEPLOY_VERSAO: "v2", DEPLOY_VERSAO_ANTERIOR: "v1", DEPLOY_INICIO: "1700000000" };
  assert.notEqual(rodar(porLabel, '"v2"=0.9\n"v1"=0.4\n', v).codigo, 0);
  assert.equal(rodar(porLabel, '"v2"=0.5\n"v1"=0.4\n', v).codigo, 0);
  assert.equal(rodar(porLabel, '"v2"=0.9\n"v1"=\n', v).codigo, 0); // sem anterior: só o limite vale
  const r = rodar({ consultas: [c("p99", { piora_max: 2 })] }, "1700000000=0.1\nconta_p99=0.3\n", v);
  assert.notEqual(r.codigo, 0); assert.match(r.log, /time=1700000000/);
});

test("sem PROMETHEUS_URL avisa que não conferiu, sem reprovar", pular, () => {
  const r = rodar({ consultas: [c("erro", { limite: 0.02 })] }, "conta_erro=9\n", { PROMETHEUS_URL: "" });
  assert.equal(r.codigo, 0);
  assert.match(r.texto, /falta o secret PROMETHEUS_URL.*NÃO as métricas/);
});
