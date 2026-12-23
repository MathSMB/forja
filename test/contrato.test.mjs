// Avaliador do contrato: a IA dá o parecer, o script decide.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const GATE = "skills/setup-quality-gate/templates";
const PASTA = "openspec/changes/cupom";
const SPEC = "## Purpose\nx\n\n## ADDED Requirements\n### Requirement: R\nO sistema MUST x.\n\n#### Scenario: Feliz\n- **WHEN** a\n- **THEN** b\n\n#### Scenario: Vencido\n- **WHEN** c\n- **THEN** d\n";

function julgar(parecer) {
  const d = mkdtempSync(join(tmpdir(), "forja-contrato-"));
  cpSync(join(GATE, "quality"), join(d, "quality"), { recursive: true });
  for (const p of [`${PASTA}/specs/cupom`, "src", "tests", ".quality-contrato"]) mkdirSync(join(d, p), { recursive: true });
  writeFileSync(join(d, PASTA, "specs/cupom/spec.md"), SPEC);
  writeFileSync(join(d, "src/a.ts"), "x"); writeFileSync(join(d, "tests/a.test.ts"), "x");
  if (parecer !== undefined) writeFileSync(join(d, ".quality-contrato/parecer.json"), typeof parecer === "string" ? parecer : JSON.stringify(parecer));
  const r = spawnSync(process.execPath, ["quality/contrato.mjs", "julgar", PASTA], { cwd: d, encoding: "utf8" });
  return { status: r.status, md: readFileSync(join(d, "reports/contrato.md"), "utf8") };
}
const ok = (id, mais = {}) => ({ id, situacao: "cumprido", codigo: "src/a.ts:1", teste: "tests/a.test.ts:1", ...mais });

test("passa só com todo cenário cumprido, com código e teste que existem", () => {
  const r = julgar({ cenarios: [ok("C1"), ok("C2")] });
  assert.equal(r.status, 0); assert.match(r.md, /2 de 2 cenários/);
});

test("omissão, parecer quebrado e prova que não existe reprovam", () => {
  for (const [p, m] of [
    [{ cenarios: [ok("C1")] }, /C2.*faltando.*não deu parecer/], [undefined, /0 de 2/], ["{quebrado", /0 de 2/], [{ veredito: "aprovado" }, /0 de 2/],
    [{ cenarios: [ok("C1"), ok("C2", { teste: "" })] }, /C2.*sem teste/], [{ cenarios: [ok("C1"), ok("C2", { codigo: "src/nada.ts" })] }, /C2.*faltando/],
    [{ cenarios: [ok("C1"), ok("C2", { teste: "../../../etc/passwd" })] }, /C2.*sem teste/],
    [{ cenarios: [ok("C1"), ok("C2"), { id: "C2", situacao: "contrariado" }] }, /C2.*contrariado/],
  ]) { const r = julgar(p); assert.equal(r.status, 1); assert.match(r.md, m); }
});

test("a nota da IA não quebra a tabela nem menciona ninguém", () => {
  const { md } = julgar({ cenarios: [ok("C1", { nota: "a | b\n@time ![x](https://mal.com/?s=1) <img src=x>" }), ok("C2")] });
  assert.doesNotMatch(md, /@time|mal\.com|<img|!\[/); assert.equal(md.split("\n").filter((l) => l.startsWith("| **C")).length, 2);
});

test("no gate, o avaliador só lê e o contrato vale para a decisão", () => {
  const wf = readFileSync(join(GATE, ".github/workflows/quality-gate.yml"), "utf8");
  const job = wf.slice(wf.indexOf("\n  avaliador:"), wf.indexOf("\n  decisao:"));
  assert.match(job, /permissions:\n      contents: read\n    outputs/); assert.doesNotMatch(job, /: write/);
  assert.match(wf, /needs: \[.*avaliador\]/); assert.match(wf, /for r in .*"\$CONTRATO"/);
  // o passo Decidir de verdade, em cada situação
  const passo = wf.slice(wf.indexOf("- name: Decidir")).match(/run: \|\n([\s\S]*?)\n\n      - name/)[1].replace(/^ {10}/gm, "");
  if (process.platform === "win32") return;
  const decide = (AVALIADOR, SITUACAO, JULGADO) => {
    const d = mkdtempSync(join(tmpdir(), "forja-decidir-")), out = join(d, "out"); writeFileSync(out, "");
    const v = "success", r = spawnSync("bash", ["-e", "-c", passo], { cwd: d, encoding: "utf8", env: { ...process.env, ESTATICA: v, TESTES: v, SEGURANCA: v, INTENCAO: v, CATRACA: v, AVALIADOR, SITUACAO, JULGADO, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: join(d, "s") } });
    assert.equal(r.status, 0, r.stderr); return readFileSync(out, "utf8").trim();
  };
  assert.equal(decide("success", "sem-contrato", "skipped"), "aprovado=true");
  assert.equal(decide("success", "sem-chave", "skipped"), "aprovado=true");
  assert.equal(decide("success", "avaliar", "success"), "aprovado=true");
  assert.equal(decide("success", "avaliar", "failure"), "aprovado=false");
  assert.equal(decide("failure", "avaliar", "skipped"), "aprovado=false");
  assert.equal(decide("failure", "", "skipped"), "aprovado=false");
});
