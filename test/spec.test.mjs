// Skill spec: validar, listar cenários, arquivar e ler o campo do PR.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";

const SCRIPT = resolve("skills/spec/scripts/spec.mjs");
const blocos = [...readFileSync("skills/spec/references/formato.md", "utf8").replace(/\r\n/g, "\n").matchAll(/```markdown\n([\s\S]*?)```/g)].map((m) => m[1]);
const [PROPOSTA, CONTRATO, TAREFAS] = blocos;
const MUDANCA = "openspec/changes/adiciona-cupom";

function projeto(arquivos = {}) {
  const d = mkdtempSync(join(tmpdir(), "forja-spec-"));
  const base = { [`${MUDANCA}/proposal.md`]: PROPOSTA, [`${MUDANCA}/specs/cupom/spec.md`]: CONTRATO, [`${MUDANCA}/tasks.md`]: TAREFAS };
  for (const [p, t] of Object.entries({ ...base, ...arquivos })) { mkdirSync(dirname(join(d, p)), { recursive: true }); writeFileSync(join(d, p), t); }
  return d;
}
const roda = (cwd, args, env = {}) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: "utf8", env: { ...process.env, ...env } });

test("o exemplo da referência é uma spec válida, com os cenários no contrato", () => {
  const d = projeto();
  assert.equal(roda(d, ["validar", MUDANCA]).status, 0);
  const c = JSON.parse(roda(d, ["cenarios", MUDANCA]).stdout);
  assert.deepEqual(c.map((x) => x.cenario), ["Cupom de 10%", "Cupom vencido"]);
  assert.match(c[1].passos, /Cupom vencido/);
});

test("recusa spec incompleta, dizendo o que falta", () => {
  const sem = (f) => roda(projeto({ [`${MUDANCA}/specs/cupom/spec.md`]: f(CONTRATO) }), ["validar", MUDANCA]);
  for (const [f, msg] of [
    [(t) => t.replace("(MUST)", ""), /MUST ou SHALL/],
    [(t) => t.replace(/- \*\*THEN\*\* o total não muda.*/, ""), /"Cupom vencido" precisa de/],
    [(t) => t.slice(0, t.indexOf("#### Scenario: Cupom vencido")), /um cenário só/],
    [(t) => t.replace("ADDED", "MODIFIED"), /não existe em/],
    [() => "nada", /nenhum requisito/],
  ]) { const r = sem(f); assert.equal(r.status, 1); assert.match(r.stdout, msg); }
});

test("arquivar: soma, muda, tira e renomeia na spec viva; só com tudo marcado", () => {
  const d = projeto();
  assert.match(roda(d, ["arquivar", "adiciona-cupom"]).stderr, /tarefa sem marcar/);
  writeFileSync(join(d, MUDANCA, "tasks.md"), TAREFAS.replace("[ ]", "[x]"));
  assert.equal(roda(d, ["arquivar", "adiciona-cupom"]).status, 0);
  assert.ok(!existsSync(join(d, MUDANCA)));
  const viva = join(d, "openspec/specs/cupom/spec.md");
  assert.match(readFileSync(viva, "utf8"), /## Purpose\n\nPermite[\s\S]*## Requirements[\s\S]*Requirement: Aplicar cupom válido/);
  const cen = "\n#### Scenario: a\n- **WHEN** x\n- **THEN** y\n\n#### Scenario: b\n- **WHEN** x\n- **THEN** z\n";
  const n = "openspec/changes/troca";
  mkdirSync(join(d, n, "specs/cupom"), { recursive: true });
  writeFileSync(join(d, n, "proposal.md"), PROPOSTA); writeFileSync(join(d, n, "tasks.md"), "- [x] 1.1 a\n");
  writeFileSync(join(d, n, "specs/cupom/spec.md"), `## RENAMED Requirements\n- FROM: \`### Requirement: Aplicar cupom válido\`\n- TO: \`### Requirement: Usar cupom\`\n\n## MODIFIED Requirements\n### Requirement: Usar cupom\nO sistema MUST trocar.\n${cen}\n## ADDED Requirements\n### Requirement: Outro\nO sistema MUST somar $& e $1.\n${cen}`);
  const r = roda(d, ["arquivar", "troca"]); assert.equal(r.status, 0, r.stderr);
  const t = readFileSync(viva, "utf8");
  assert.ok(!t.includes("Aplicar cupom válido")); assert.match(t, /Usar cupom\nO sistema MUST trocar/); assert.match(t, /somar \$& e \$1/);
});

test("campo Spec do PR: caminho, n/a, ausente, inválido e tentativa de sair da pasta", () => {
  const d = projeto({ "quality/gate.config.json": '{"spec":{"campo":"Spec:","exigirCampo":true}}' });
  const campo = (PR_BODY, env = {}) => roda(d, ["campo"], { PR_BODY, ...env }).stdout;
  assert.match(campo(`RFC/ADR: n/a\nSpec: ${MUDANCA}\n`), new RegExp(`status=ok\npasta=${MUDANCA}\nfalhar=false`));
  assert.match(campo("Spec: `adiciona-cupom`"), /status=ok/);
  assert.match(campo(`Spec: https://github.com/o/r/tree/main/${MUDANCA}`), /status=ok/);
  assert.match(campo("Spec: n/a"), /status=na\npasta=\nfalhar=false/);
  assert.match(campo("Spec: <!-- pasta -->"), /status=ausente\npasta=\nfalhar=true/);
  assert.match(campo("", { PR_DE_ROBO: "true" }), /falhar=false/);
  for (const ruim of ["Spec: openspec/changes/../../etc", "Spec: nao-existe", "Spec: ok$(id)"]) assert.match(campo(ruim), /status=invalido\npasta=\nfalhar=true/);
});

test("o gate leva o mesmo spec.mjs, e contrato é alto risco (menos marcar tarefa)", () => {
  assert.equal(readFileSync(SCRIPT, "utf8"), readFileSync("skills/setup-quality-gate/templates/quality/spec.mjs", "utf8"));
  const d = mkdtempSync(join(tmpdir(), "forja-risco-"));
  cpSync("skills/setup-quality-gate/templates/quality", join(d, "quality"), { recursive: true });
  const risco = (...l) => spawnSync(process.execPath, ["quality/risk.mjs", "10"], { cwd: d, input: l.join("\n"), encoding: "utf8" }).stdout.trim();
  assert.equal(risco(`modified\t${MUDANCA}/specs/cupom/spec.md`), "alto");
  assert.equal(risco(`modified\t${MUDANCA}/tasks.md`, "added\tdocs/a.md"), "baixo");
  assert.equal(risco(`added\t${MUDANCA}/tasks.md`), "alto");
  assert.equal(risco("modified\topenspec/changes/a/b/tasks.md"), "alto");
});
