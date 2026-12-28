import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

const T = resolve("skills/setup-quality-gate/templates"), nova = () => mkdtempSync(join(tmpdir(), "forja-ds-"));
function projeto(com = true) {
  const d = nova();
  cpSync(join(T, "quality"), join(d, "quality"), { recursive: true });
  cpSync(join(T, "REVIEW.md"), join(d, "REVIEW.md")); cpSync(join(T, "CLAUDE.quality.md"), join(d, "CLAUDE.md"));
  if (com) { mkdirSync(join(d, "src/components/ui"), { recursive: true }); mkdirSync(join(d, "design")); writeFileSync(join(d, "design/tokens.json"), "{}"); }
  return { d, le: (p) => readFileSync(join(d, p), "utf8"),
    roda: (...a) => spawnSync(process.execPath, [resolve("skills/setup-quality-gate/scripts/design-system.mjs"), ...a], { cwd: d, encoding: "utf8" }),
    risco: (entrada, modo = "1") => spawnSync(process.execPath, ["quality/risk.mjs", modo], { cwd: d, input: entrada, encoding: "utf8" }).stdout.trim() };
}

test("design system: sem ele, nenhum arquivo muda", () => {
  const p = projeto(false), antes = ["REVIEW.md", "CLAUDE.md", "quality/risk-paths.json"].map(p.le), r = p.roda();
  assert.equal(r.status, 0); assert.match(r.stdout, /sem design system/);
  assert.deepEqual(["REVIEW.md", "CLAUDE.md", "quality/risk-paths.json"].map(p.le), antes);
  assert.equal(p.roda("--componentes", "nao/tem").status, 1);
});

test("design system: acha os tokens da skill design, escreve a regra uma vez só e ajusta o risco", () => {
  const p = projeto(); assert.equal(p.roda("--duas-propostas").status, 0); assert.match(p.le("REVIEW.md"), /duas propostas/);
  assert.equal(p.roda().status, 0);
  for (const f of ["REVIEW.md", "CLAUDE.md"]) { assert.equal(p.le(f).split("design-system:inicio").length, 2); assert.match(p.le(f), /src\/components\/ui\/[\s\S]*design\/tokens\.json/); assert.doesNotMatch(p.le(f), /duas propostas/); }
  assert.equal(p.risco("modified\tdesign/tokens.json"), "medio");
  assert.equal(p.risco("added\tsrc/components/ui/Botao2.tsx\nmodified\tsrc/components/ui/Botao.tsx\nadded\tsrc/x.ts\nmodified\tdesign/referencia/a.png", "--humano"), "src/components/ui/Botao2.tsx\ndesign/referencia/a.png");
  assert.equal(p.risco("modified\tsrc/components/ui/Botao.tsx", "--humano"), "");
});

test("design system: o robô não faz merge de componente novo", { skip: process.platform === "win32" || spawnSync("jq", ["--version"]).status !== 0 }, () => {
  const wf = readFileSync(join(T, ".github/workflows/auto-merge.yml"), "utf8");
  const passo = wf.slice(wf.indexOf("- name: Decidir e fazer o merge")).match(/run: \|\n([\s\S]*)$/)[1].replace(/^ {10}/gm, "");
  const p = projeto(); p.roda();
  const merge = (status) => {
    const bin = nova(), log = join(bin, "log"); writeFileSync(log, "");
    writeFileSync(join(bin, "gh"), `#!/usr/bin/env bash\necho "$*" >> ${log}\ncase "$1 $2" in "pr list") echo 9;; "pr view") echo '{"isDraft":false,"labels":[],"headRefOid":"abc","additions":1,"deletions":1}';; "api "*) case "$*" in *actions/runs*) echo '{"workflow_runs":[{"name":"quality-gate","status":"completed","conclusion":"success","run_number":1}]}'; exit;; *check-runs*) exit;; esac; printf '${status}\\tsrc/components/ui/Novo.tsx\\n';; esac\n`); chmodSync(join(bin, "gh"), 0o755);
    const r = spawnSync("bash", ["-c", passo], { cwd: p.d, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_REPO: "o/r", BRANCH: "b", PRINCIPAL: "main", SHA: "abc", TOKEN_LEITURA: "t" } });
    assert.equal(r.status, 0, r.stderr); return readFileSync(log, "utf8");
  };
  assert.match(merge("added"), /--add-label precisa-humano[\s\S]*- `src\/components\/ui\/Novo\.tsx`/); assert.doesNotMatch(merge("added"), /pr merge/);
  assert.match(merge("modified"), /pr merge 9/);
});
