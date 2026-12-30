// Conferência de migração de banco no quality gate.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { conferir, ehMigracao, justificativa, lerCodigo, lerSql } from "../skills/setup-quality-gate/templates/quality/migracoes.mjs";

const GATE = resolve("skills/setup-quality-gate/templates"), tipos = (s) => lerSql(s).map((a) => a.tipo);

test("SQL que perde dado, quebra o que está no ar ou falha com linhas", () => {
  for (const [s, t] of [
    ["DROP TABLE clientes;", "apaga"], ['DROP TABLE IF EXISTS "public"."clientes" CASCADE', "apaga"], ["ALTER TABLE a DROP COLUMN b", "apaga"], ["ALTER TABLE `a` DROP `b`", "apaga"], ["truncate table a", "apaga"], ["drop schema x cascade", "apaga"],
    ["ALTER TABLE a RENAME COLUMN b TO c", "renomeia"], ["alter table a rename to b", "renomeia"], ["RENAME TABLE a TO b", "renomeia"], ["ALTER TABLE a CHANGE b c int", "renomeia"], ["EXEC sp_rename 'a.b', 'c'", "renomeia"],
    ["ALTER TABLE a ALTER COLUMN b TYPE int USING b::int", "tipo"], ["ALTER TABLE a ALTER COLUMN b SET DATA TYPE text", "tipo"], ["ALTER TABLE a MODIFY b varchar(10)", "tipo"], ["ALTER TABLE a ALTER COLUMN b varchar(10)", "tipo"],
    ["ALTER TABLE a ADD COLUMN b int NOT NULL", "obrigatoria"], ["ALTER TABLE a ADD b int NOT NULL", "obrigatoria"], ["ALTER TABLE a ALTER COLUMN b SET NOT NULL", "obrigatoria"],
    ["DELETE FROM a", "todas"], ["update a set b = 1", "todas"], ["DO $$ BEGIN DROP TABLE a; END $$", "apaga"],
  ]) assert.deepEqual(tipos(s), [t], s);
  assert.deepEqual(tipos("ALTER TABLE a ADD COLUMN x numeric(10,2), DROP COLUMN y, ALTER COLUMN z TYPE text"), ["apaga", "tipo"]);
  assert.equal(lerSql("-- oi\n\nCREATE TABLE x(a int);\n\n  DROP TABLE a;")[0].linha, 5);
});

test("mudança segura passa", () => {
  for (const s of ["CREATE TABLE a (b int NOT NULL)", "ALTER TABLE a ADD COLUMN b int", "ALTER TABLE a ADD COLUMN b int NOT NULL DEFAULT 0", "ALTER TABLE a ADD COLUMN b bigserial NOT NULL", "ALTER TABLE a ADD CONSTRAINT c CHECK (b IS NOT NULL)", "ALTER TABLE a DROP CONSTRAINT c", "DROP INDEX i",
    "ALTER TABLE a ALTER COLUMN b DROP NOT NULL", "ALTER TABLE a ALTER COLUMN b SET DEFAULT 1", "DELETE FROM a WHERE b = 1", "update a x set b = 1 where c", "-- DROP TABLE a", "/* DROP TABLE a; */ select 1", "INSERT INTO a VALUES ('; DROP TABLE a;')", "CREATE TABLE t(a int); DROP TABLE t;", "CREATE TEMP TABLE t(a int); DROP TABLE t",
    "CREATE FUNCTION f() RETURNS void AS $$ BEGIN DELETE FROM a; END $$ LANGUAGE plpgsql", "ALTER TABLE a ADD COLUMN b text; UPDATE a SET b = 'x';", "CREATE TABLE a(b int);\n-- +goose Down\nDROP TABLE a2;", "CREATE TABLE a(b int);\n-- migrate:down\nDROP TABLE a2;",
    'CREATE TABLE "new_U" ("id" int); INSERT INTO "new_U" SELECT id FROM "U"; DROP TABLE "U"; ALTER TABLE "new_U" RENAME TO "U";', "CREATE POLICY p ON a FOR DELETE USING (true)"]) assert.deepEqual(tipos(s), [], s);
});

test("acha a migração pelo caminho, e ignora desfazer, teste e o que não é migração", () => {
  for (const f of ["prisma/migrations/2026_x/migration.sql", "supabase/migrations/1.sql", "db/migrate/2026_a.rb", "app/migrations/0002_x.py", "alembic/versions/a.py", "src/main/resources/db/migration/V2__a.sql", "sql/V1.2__b.sql", "drizzle/0001_a.sql", "database/migrations/2026_a.php"]) assert.ok(ehMigracao(f), f);
  for (const f of ["src/a.sql", "migrations/1.down.sql", "migrations/1/down.sql", "db/U2__a.sql", "db/migration/R__views.sql", "app/migrations/__init__.py", "test/migrations/1.sql", "prisma/migrations/migration_lock.toml", "drizzle/meta/_journal.json", "docs/migration.md"]) assert.ok(!ehMigracao(f), f);
  assert.ok(ehMigracao("banco/scripts/1.sql", ["banco/scripts/"]));
});

test("migração em código vira aviso, sem confundir com o desfazer", () => {
  assert.deepEqual(lerCodigo("def upgrade():\n    op.drop_column('a', 'b')\n\ndef downgrade():\n    op.drop_table('x')\n").map((a) => [a.tipo, a.linha]), [["apaga", 2]]);
  assert.deepEqual(lerCodigo("exports.up = (k) => k.schema.createTable('a')\nexports.down = (k) => k.schema.dropTable('a')\n"), []);
  assert.deepEqual(lerCodigo("public function up(): void\n{\n  Schema::create('a', fn);\n}\npublic function down(): void\n{\n  Schema::dropIfExists('a');\n}\n"), []);
  assert.equal(lerCodigo("class A < ActiveRecord::Migration[8.0]\n  def change\n    rename_column :a, :b, :c\n  end\nend")[0].tipo, "renomeia");
  assert.equal(lerCodigo("operations = [\n  migrations.RemoveField(model_name='a', name='b'),\n]")[0].tipo, "apaga");
  const { achados } = conferir([{ status: "A", caminho: "db/migrate/1_a.rb" }], () => "def change\n  drop_table :a\nend"); assert.equal(achados[0].nivel, "aviso");
});

test("tabela criada em outra migração do mesmo PR ainda não tem dado", () => {
  const f = { "migrations/1.sql": "CREATE TABLE a(b int);", "migrations/2.sql": "ALTER TABLE a DROP COLUMN b;" };
  assert.deepEqual(conferir(Object.keys(f).map((caminho) => ({ status: "A", caminho })), (x) => f[x]).achados, []);
});

test("no PR: reprova, aceita com justificativa, cobra migração antiga mexida e cala sem banco", () => {
  const d = mkdtempSync(join(tmpdir(), "forja-migra-")), git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: d, encoding: "utf8" });
  const poe = (f, t) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); };
  cpSync(join(GATE, "quality"), join(d, "quality"), { recursive: true }); git("init", "-q", "-b", "main"); poe("migrations/1.sql", "CREATE TABLE a(b int);"); git("add", "-A"); git("commit", "-qm", "x"); git("checkout", "-qb", "f");
  const roda = (PR_BODY = "") => { const env = { ...process.env, BASE: "main", PR_BODY }; delete env.GITHUB_STEP_SUMMARY; const r = spawnSync(process.execPath, ["quality/migracoes.mjs"], { cwd: d, env, encoding: "utf8" }); return { s: r.status, o: r.stdout + r.stderr }; };
  poe("src/a.js", "x"); git("add", "-A"); git("commit", "-qm", "x"); assert.deepEqual(roda(), { s: 0, o: "Migrações: nenhuma neste PR.\n" });
  poe("migrations/2.sql", "ALTER TABLE a\n  DROP COLUMN b;"); git("add", "-A"); git("commit", "-qm", "x");
  const r = roda(); assert.equal(r.s, 1); assert.match(r.o, /::error file=migrations\/2\.sql,line=1::Migração: apaga a coluna a\.b/); assert.match(r.o, /Migração: <por que é seguro>/);
  const j = roda("RFC/ADR: n/a\nMigração: a coluna nunca foi usada, backup feito"); assert.equal(j.s, 0); assert.match(j.o, /::warning[\s\S]*merge é de uma pessoa/); assert.equal(roda("Migração: ok").s, 1);
  poe("migrations/2.sql", "CREATE TABLE z(b int);"); poe("migrations/1.sql", "CREATE TABLE a(b text);"); git("add", "-A"); git("commit", "-qm", "x"); assert.match(roda().o, /mexe em migração que já está na principal/);
  assert.equal(justificativa("**Migração:** n/a porque não tem banco"), "");
});

test("migração é sempre risco alto no robô, e o gate roda a conferência", () => {
  const d = mkdtempSync(join(tmpdir(), "forja-migra-")); cpSync(join(GATE, "quality"), join(d, "quality"), { recursive: true }); writeFileSync(join(d, "quality/risk-paths.json"), '{"alto":[],"medio":[],"baixo":["src/","db/"]}');
  const risco = (f) => spawnSync(process.execPath, ["quality/risk.mjs", "10"], { cwd: d, input: `added\t${f}\n`, encoding: "utf8" }).stdout.trim();
  assert.equal(risco("db/migrate/1_a.rb"), "alto"); assert.equal(risco("src/a.js"), "baixo");
  const wf = readFileSync(join(GATE, ".github/workflows/quality-gate.yml"), "utf8"), job = wf.slice(wf.indexOf("\n  intencao:"), wf.indexOf("\n  avaliador:"));
  assert.match(job, /run: node quality\/migracoes\.mjs/); assert.match(job, /BASE: \$\{\{ github\.event\.pull_request\.base\.sha \}\}/);
});
