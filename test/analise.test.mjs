import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fatosDoGit, lerEventos, periodos, resumirSessao, sinais } from "../skills/analise/scripts/analise.mjs";

const SCRIPT = resolve("skills/analise/scripts/analise.mjs");

function repo(commits) {
  const d = mkdtempSync(join(tmpdir(), "forja-analise-"));
  const git = (...a) => { const r = spawnSync("git", ["-c", "commit.gpgsign=false", "-c", "user.name=Ana", "-c", "user.email=ana@exemplo.test", ...a], { cwd: d, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); };
  git("init", "-q", "-b", "main");
  for (const [m, arquivos] of commits) {
    for (const [f, t] of Object.entries(arquivos)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); }
    git("add", "-A"); git("commit", "-qm", m);
  }
  return d;
}

test("fatos: conta tipos, testes, linhas longas e rastros da Forja, sem mudar o projeto", () => {
  const d = repo([["chore: base", { "biome.json": "{}", ".claude/skills/spec/SKILL.md": "x" }],
    ["feat: a", { "src/a.ts": `${"x".repeat(200)}\ncurta\n`, "src/a.test.ts": "test('a', () => {})\ntest.skip('b', () => {})\n", "openspec/changes/a/proposal.md": "a" }]]);
  const f = fatosDoGit(d);
  assert.deepEqual([f.tipos.feat, f.testes.casos, f.testes.pulados, f.codigo.longas, f.forja.specs], [1, 1, 1, 1, 1]);
  assert.deepEqual([f.lint, f.forja.skills], [["biome.json"], ["spec"]]);
  const s = spawnSync(process.execPath, [SCRIPT, "fatos"], { cwd: d, encoding: "utf8" });
  assert.equal(s.status, 0, s.stderr);
  assert.match(s.stdout, /sem remoto no GitHub/);
  assert.equal(spawnSync("git", ["status", "--porcelain"], { cwd: d, encoding: "utf8" }).stdout, "");
});

test("períodos separam o trabalho quando há mais de uma hora parada", () => {
  const p = periodos(["2026-12-24T10:00:00Z", "2026-12-24T10:40:00Z", "2026-12-24T14:00:00Z"]);
  assert.deepEqual(p.map((x) => x.commits), [2, 1]);
});

test("sinais apontam processo largado, PR sem revisão e issue relâmpago; projeto em ordem não tem sinal", () => {
  const base = { raso: false, tipos: { feat: 30 }, codigo: { linhas: 5000, longas: 900 }, testes: { arquivos: 9, casos: 40, pulados: 0 }, lint: [], workflows: ["ci.yml"], forja: { skills: ["spec"], rastros: [], specs: 1 } };
  const ruim = sinais(base, { principal: "claude/x", protegida: false, prs: { mergeados: 20, medianaMin: 3, amostra: 15, semRevisao: 15 }, issues: { relampago: 14, abertas: ["#1 a"] }, ci: { rodadas: 9 } }).join("\n");
  for (const t of ["1 spec(s) para 30", "18% das linhas", "até 3 min", "15 de 15", "não tem proteção", "branch de trabalho", "14 issues"]) assert.ok(ruim.includes(t), t);
  const bom = { ...base, codigo: { linhas: 5000, longas: 0 }, lint: ["biome.json"], forja: { ...base.forja, specs: 12 } };
  assert.deepEqual(sinais(bom, { principal: "main", protegida: true, prs: { mergeados: 20, medianaMin: 300, amostra: 15, semRevisao: 0 }, issues: { relampago: 0, abertas: [] }, ci: { rodadas: 9 } }), []);
});

const uso = (id, command) => ({ type: "tool_use", id, name: "Bash", input: { command } });
const conversa = [
  ["user", "faz tudo em 2 horas"],
  ["assistant", [{ type: "tool_use", id: "s", name: "Skill", input: { skill: "spec" } }, uso("t1", "npm test"), uso("t2", "npx vitest run | tail -5 && gh api -X PUT repos/a/b/pulls/5/merge")]],
  ["user", [{ type: "tool_result", tool_use_id: "t1", content: "Tests  2 failed | 3 passed" }, { type: "tool_result", tool_use_id: "t2", content: [{ type: "text", text: "Tests 5 passed, 0 failed" }] }]],
  ["user", "This session is being continued from a previous conversation"],
];

test("sessões: lê o .jsonl local e as páginas da nuvem com o mesmo resultado, sem contar evento repetido", () => {
  const local = conversa.map(([role, content], i) => JSON.stringify({ type: role, uuid: `u${i}`, timestamp: `2026-12-24T10:0${i}:00Z`, message: { role, content } })).join("\n") + "\nlinha quebrada";
  const data = conversa.map(([role, content], i) => ({ created_at: `2026-12-24T10:0${i}:00Z`, [role]: { uuid: `u${i}`, message: { role, content } } }));
  const nuvem = `<outra-sessao>\naviso\n${JSON.stringify({ ccr: { data } })}\n</outra-sessao>`;
  const a = resumirSessao(lerEventos(local)), b = resumirSessao([...lerEventos(nuvem), ...lerEventos(nuvem)]);
  assert.deepEqual(a, b);
  assert.deepEqual([a.testes, a.falhas, a.merges, a.resumosDeContexto, a.pedidos.length], [2, 1, 1, 1, 1]);
  assert.deepEqual(a.skills, { spec: 1 });
});

test("sessões: só acusa merge arriscado quando o pipe esconde a falha", () => {
  const n = (c) => resumirSessao([{ id: "1", data: "2026-12-24T10:00:00Z", papel: "assistant", conteudo: [uso("x", c)] }]).mergeArriscado.length;
  assert.equal(n("npm test | tail -3 && gh pr merge 5"), 1);
  for (const c of ["npm test && gh pr merge 5", "set -o pipefail; npm test | tail && gh pr merge 5", "gh pr merge 5", "gh pr view 5 | head && gh pr checks 5"]) assert.equal(n(c), 0, c);
});

const preparar = (d, ...a) => spawnSync(process.execPath, [SCRIPT, "preparar", ...a], { cwd: d, encoding: "utf8" });
const noGit = (d, ...a) => spawnSync("git", a, { cwd: d, encoding: "utf8" }).stdout.trim();

test("preparar instala numa cópia à parte e não encosta no trabalho aberto", () => {
  const d = repo([["chore: a", { "a.ts": "1", "CLAUDE.md": "minhas regras\n" }]]);
  writeFileSync(join(d, "a.ts"), "trabalho pela metade");
  const r = preparar(d);
  assert.equal(r.status, 0, r.stderr);
  const pasta = r.stdout.match(/^Pasta: (.+)$/m)[1];
  assert.equal(noGit(pasta, "branch", "--show-current"), "chore/forja");
  for (const f of ["docs/forja/diario.md", ".claude/skills/analise/SKILL.md", ".claude/settings.json"]) assert.ok(existsSync(join(pasta, f)), f);
  assert.match(readFileSync(join(pasta, "CLAUDE.md"), "utf8"), /^minhas regras/);
  assert.equal(readFileSync(join(pasta, "a.ts"), "utf8"), "1");
  assert.equal(noGit(d, "status", "--porcelain"), "M a.ts");
  assert.equal(noGit(d, "branch", "--show-current"), "main");
  assert.match(preparar(d).stderr, /já existe/);
});

test("preparar respeita o gate, a principal e a árvore suja, e não deixa sobra se a instalação falhar", () => {
  const gate = repo([["chore: a", { "quality/gate.config.json": "{}" }]]);
  assert.match(preparar(gate).stderr, /Quem roda é o usuário/);
  const d = repo([["chore: a", { "a.ts": "1" }]]);
  assert.match(preparar(d, "--aqui").stderr, /não vale na principal/);
  assert.match(preparar(d, "--blocos", "99").stderr, /não deixei nada para trás/);
  assert.equal(noGit(d, "branch", "--list", "chore/forja") + noGit(d, "worktree", "list").split("\n").length, "1");
  noGit(d, "checkout", "-qb", "feat/x");
  writeFileSync(join(d, "a.ts"), "2");
  assert.match(preparar(d, "--aqui").stderr, /sem commit/);
  noGit(d, "checkout", "-q", "a.ts");
  assert.equal(preparar(d, "--aqui").status, 0);
  assert.ok(existsSync(join(d, "docs/forja/diario.md")));
});

test("o mapa de cobertura só cita skill que existe, e todo veredito é conhecido", () => {
  const linhas = readFileSync("skills/analise/references/cobertura.md", "utf8").split("\n").filter((l) => /^\| (?!Problema|---)/.test(l));
  assert.ok(linhas.length > 25);
  const skills = readdirSync("skills");
  for (const l of linhas) {
    const [, , veredito, onde] = l.split("|").map((c) => c.trim());
    assert.match(veredito, /^(Barra|Barra em parte|Orienta|Passa)$/, l);
    if (veredito !== "Passa") assert.ok(skills.some((s) => onde.includes(`\`${s}\``)), `sem skill: ${l}`);
  }
});

test("a skill funciona instalada: o diário vem junto", () => {
  const d = repo([["chore: a", { "a.md": "a" }]]);
  assert.equal(spawnSync(process.execPath, [resolve("bin/forja.mjs"), "init", "--blocos", "rotina", "--ia", "claude"], { cwd: d }).status, 0);
  assert.ok(existsSync(join(d, ".claude/skills/analise/references/cobertura.md")));
  const s = spawnSync(process.execPath, [join(d, ".claude/skills/analise/scripts/analise.mjs"), "fatos"], { cwd: d, encoding: "utf8" });
  assert.equal(s.status, 0, s.stderr);
});
