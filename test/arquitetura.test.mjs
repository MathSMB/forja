// Decisão de arquitetura (ADR) que vira regra conferida no PR.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { furosDe, importsDe, lerRegras, resolvedor } from "../skills/setup-quality-gate/templates/quality/arquitetura.mjs";

const GATE = resolve("skills/setup-quality-gate/templates");
/** arquivos: { caminho: texto }. Devolve os imports de `de` que furam `naoPode`. */
const furos = (arquivos, de, naoPode, exceto) => { const res = resolvedor(Object.keys(arquivos), (f) => arquivos[f]), r = [{ adr: "ADR-1", porque: "x", de, naoPode, exceto }]; return Object.keys(arquivos).flatMap((f) => furosDe(f, arquivos[f], r, res)).map((x) => `${x.arquivo}:${x.linha} ${x.importa}`); };

test("JavaScript e TypeScript: relativo, apelido, pacote, require e import dinâmico", () => {
  const banco = { "src/banco/cliente.ts": "", "src/banco/index.ts": "", "src/util/a.ts": "" }, r = (t, mais = {}) => furos({ ...banco, "src/telas/x.tsx": t, ...mais }, ["src/telas/"], ["src/banco/", "pg", "@prisma/client"]).length;
  for (const t of ["import { a } from '../banco/cliente'", 'import a from "../banco/cliente.js"', "import '../banco'", "export * from '../banco/cliente'", "const a = require('../banco/cliente')", "const a = await import('../banco/cliente')", "import {\n  a,\n  b,\n} from '../banco/cliente';", "import pg from 'pg'", "import x from 'pg/lib/a'", "import { P } from '@prisma/client'", "import a from '@/banco/cliente'"]) assert.equal(r(t), 1, t);
  for (const t of ["import a from '../util/a'", "import pg from 'pgx'", "// import a from '../banco/cliente'", "/* import a from '../banco/cliente' */", "import type { A } from '../banco/cliente'", "const t = 'banco/cliente'", "import react from 'react'"]) assert.equal(r(t), 0, t);
  assert.equal(r("import a from '#db/cliente'", { "tsconfig.json": '{ // oi\n "compilerOptions": { "paths": { "#db/*": ["./src/banco/*"], }, } }' }), 1);
  assert.deepEqual(furos({ ...banco, "src/telas/x.ts": "\n\nimport a from '../banco/cliente'", "src/telas/admin/y.ts": "import a from '../../banco/cliente'" }, ["src/telas/"], ["src/banco/"], ["src/telas/admin/"]), ["src/telas/x.ts:3 ../banco/cliente"]);
  assert.equal(furos({ "packages/db/package.json": '{"name":"@app/db"}', "packages/db/index.ts": "", "apps/web/a.ts": "import a from '@app/db'" }, ["apps/web/"], ["packages/db/"]).length, 1);
});

test("Java, Kotlin, Python, Go, C# e PHP", () => {
  const J = "api/src/main/java/com/x/";
  assert.deepEqual(furos({ [`${J}repo/Cliente.java`]: "", [`${J}tela/A.java`]: "package com.x.tela;\nimport com.x.repo.Cliente;\nimport java.sql.Connection;\nimport static com.x.repo.Cliente.um;\nimport com.x.servico.B;", [`${J}servico/B.java`]: "", [`${J}tela/C.java`]: "import com.x.repo.*;" }, [`${J}tela/`], [`${J}repo/`, "java.sql"]),
    [`${J}tela/A.java:2 com.x.repo.Cliente`, `${J}tela/A.java:3 java.sql.Connection`, `${J}tela/A.java:4 com.x.repo.Cliente.um`, `${J}tela/C.java:1 com.x.repo.*`]);
  assert.deepEqual(furos({ "app/db/models.py": "", "app/db/__init__.py": "", "app/web/a.py": "from app.db.models import X\nfrom app import db\nfrom ..db import models\nimport sqlalchemy.orm\nimport os\n# import app.db\nfrom .b import c", "app/web/b.py": "" }, ["app/web/"], ["app/db/", "sqlalchemy"]).map((x) => x.split(" ")[0]), ["app/web/a.py:1", "app/web/a.py:2", "app/web/a.py:3", "app/web/a.py:4"]);
  assert.equal(furos({ "go.mod": "module ex.com/app\n", "db/a.go": "", "web/a.go": 'import (\n  "fmt"\n  "ex.com/app/db"\n)' }, ["web/"], ["db/"])[0], "web/a.go:3 ex.com/app/db");
  assert.equal(furos({ "Web/A.cs": "using App.Dados;\nusing System;" }, ["Web/"], ["App.Dados"]).length, 1); assert.equal(furos({ "app/Http/A.php": "use App\\Models\\X;" }, ["app/Http/"], ["App\\Models"]).length, 1);
  assert.deepEqual(importsDe("a.py", '"""\nimport x\n"""\n'), []);
});

test("regra mal escrita é explicada", () => {
  const e = (r) => lerRegras(JSON.stringify({ regras: [r] }), ["ADR-0003-camadas.md", "0007-filas.md"]).erros.join(" | "), boa = { adr: "ADR-0003", porque: "x", de: ["src/"], naoPode: ["pg"] };
  assert.equal(e(boa), ""); assert.equal(e({ ...boa, adr: "ADR-0007" }), ""); assert.match(e({ ...boa, adr: "ADR-0030" }), /não achei essa ADR/); assert.match(e({ ...boa, de: ["src"] }), /termine a pasta com \//); assert.match(e({ adr: "x" }), /número da decisão.*porque.*"de".*"naoPode"/); assert.match(lerRegras("{", []).erros[0], /JSON/);
});

test("no PR: furo antigo não trava, furo novo reprova com a ADR, e sem regra nada muda", () => {
  const d = mkdtempSync(join(tmpdir(), "forja-arq-")), git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: d, encoding: "utf8" });
  const poe = (f, t) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); }, grava = () => { git("add", "-A"); git("commit", "-qm", "x"); };
  const roda = (...a) => { const env = { ...process.env, BASE: "main" }; delete env.GITHUB_STEP_SUMMARY; const r = spawnSync(process.execPath, ["quality/arquitetura.mjs", ...a], { cwd: d, env, encoding: "utf8" }); return { s: r.status, o: r.stdout + r.stderr }; };
  cpSync(join(GATE, "quality"), join(d, "quality"), { recursive: true }); git("init", "-q", "-b", "main"); poe("src/banco/a.js", ""); poe("src/telas/velha.js", "import a from '../banco/a.js'\n"); poe("docs/adr/ADR-0003-camadas.md", "x"); grava();
  assert.deepEqual(roda(), { s: 0, o: "Arquitetura: nenhuma regra definida.\n" });
  git("checkout", "-qb", "f"); poe("docs/adr/regras.json", JSON.stringify({ regras: [{ adr: "ADR-0003", porque: "a tela fala com a API", de: ["src/telas/", "src/nada/"], naoPode: ["src/banco/"] }] })); grava();
  let r = roda(); assert.equal(r.s, 0); assert.match(r.o, /1 ponto\(s\) antigo/); assert.match(r.o, /src\/nada\/ não tem arquivo/); assert.match(roda("--tudo").o, /velha\.js:1 importa \.\.\/banco\/a\.js \(ADR-0003\)\n1 ponto/);
  poe("src/telas/velha.js", "// mexi\nimport a from '../banco/a.js'\n"); grava(); assert.equal(roda().s, 0, "mexer no arquivo antigo não cobra o furo antigo");
  git("mv", "src/telas/velha.js", "src/telas/nome.js"); grava(); assert.equal(roda().s, 0, "renomear também não");
  poe("src/telas/nova.js", "import a from '../banco/a.js'\nexport const tela = () => a.lista().map((x) => x.nome);\n"); r = roda(); assert.equal(r.s, 1, "ainda sem commit"); grava(); r = roda(); assert.equal(r.s, 1);
  assert.match(r.o, /::error file=src\/telas\/nova\.js,line=1::Arquitetura: .*ADR-0003 não deixa: a tela fala com a API/);
  poe("docs/adr/regras.json", "{"); assert.equal(roda().s, 1);
});

test("o gate roda a conferência, e o trilho da forja também, antes do PR", () => {
  const wf = readFileSync(join(GATE, ".github/workflows/quality-gate.yml"), "utf8"); assert.match(wf.slice(wf.indexOf("\n  intencao:"), wf.indexOf("\n  avaliador:")), /run: node quality\/arquitetura\.mjs/);
  assert.match(readFileSync("skills/forja/scripts/trilho.mjs", "utf8"), /quality\/arquitetura\.mjs/);
});
