// Trava contra comando que apaga sem volta: o que barra, o que deixa passar e a liberação pelo usuário.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { liberou, perigo } from "../skills/registrar-aprendizado/scripts/trava.mjs";

const S = resolve("skills/registrar-aprendizado/scripts/trava.mjs"), BIN = resolve("bin/forja.mjs");
function repo() {
  const d = realpathSync(mkdtempSync(join(tmpdir(), "forja-trava-")));
  const git = (...a) => spawnSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...a], { cwd: d, encoding: "utf8" });
  const poe = (f, t = "x\n") => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); };
  git("init", "-q", "-b", "main"); poe("src/a.js"); poe(".gitignore", "dist\nnode_modules\ndados\n*.db\n"); git("add", "-A"); git("commit", "-qm", "x");
  poe("dist/a.js"); poe("dados/clientes.csv"); poe("app.db"); poe("novo/b.js");
  return { d, git, poe, p: (c, o = {}) => perigo(c, { raiz: d, ...o }), barra: (c, o) => assert.ok(perigo(c, { raiz: d, ...o }), `devia barrar: ${c}`), passa: (c, o) => assert.equal(perigo(c, { raiz: d, ...o }), null, `devia passar: ${c}`) };
}

test("apagar pasta: barra o que não está no git, passa o que tem volta", () => {
  const r = repo();
  for (const c of ["rm -rf dados", "rm -r novo", "rm -fr ./dados/", "sudo rm -rf dados", "cd dados && rm -rf ../novo", "rm -rf .", "rm -rf *", "rm -rf ..", "rm -rf ~", "rm -rf $HOME", "rm -rf /", "rm -rf .git", 'rm -rf "$PASTA"', "bash -c 'rm -rf dados'",
    "ls && rm -rf dados || true", "rm app.db", "find . -type f -delete", "find dados -exec rm {} ;", "ls | xargs rm -rf", "rm -rf dist dados", "Remove-Item dados -Recurse -Force", 'echo "$(rm -rf dados)"', "rm --recursive dados", "rm -rf src/../dados",
    "if true; then rm -rf dados; fi"]) r.barra(c);
  for (const c of ["rm -rf dist", "rm -rf node_modules dist", "rm -rf dist/*", "rm -rf src", "rm -rf nao-existe", "rm src/a.js", "rm -f novo/b.js", "rm -rf /tmp/qualquer", "d=$(mktemp -d); cp x $d; rm -rf \"$d\"", "find . -name '*.pyc' -delete", "npm run build",
    "echo 'rm -rf dados'", "git commit -m 'remove rm -rf dados'", "grep -rn 'rm -rf' src", "rm -rf dist 2>/dev/null", "rm -rf dist > /dev/null 2>&1", "# rm -rf dados", "cat > x.md <<'F'\nrm -rf dados\nF"]) r.passa(c);
  r.poe("src/a.js", "mudei\n"); r.barra("rm -rf src");
});

test("banco: barra apagar tudo, passa consulta, filtro, teste e texto que só cita", () => {
  const r = repo(); r.poe("limpa.sql", "-- limpa\nTRUNCATE clientes;"); r.poe("cria.sql", "create table a(id int);");
  for (const c of ['psql -c "DROP TABLE clientes"', 'mysql app -e "delete from pedidos"', "echo 'drop database x' | psql", "psql <<'F'\nupdate clientes set ativo = false;\nF", "psql -f limpa.sql", "psql < limpa.sql", "cat limpa.sql | psql", 'sqlite3 app.db "DELETE FROM a"',
    'docker exec -i db psql -U x -c "truncate table a"', "npx prisma migrate reset --force", "npx prisma db push --accept-data-loss", "rails db:drop", "bundle exec rails db:reset", "php artisan migrate:fresh --seed", "python manage.py flush", "redis-cli flushall", 'mongosh --eval "db.dropDatabase()"',
    "dropdb app", "npx supabase db reset", 'npx wrangler d1 execute app --command "drop table a"', 'psql -c "select 1; delete from a"', "psql -c \"delete from a -- where id=1\""]) r.barra(c);
  for (const c of ['psql -c "select * from clientes"', 'psql -c "delete from a where id=1"', "psql -f cria.sql", "sqlite3 :memory: 'drop table a'", "sqlite3 /tmp/x.db 'drop table a'", "NODE_ENV=test npx prisma migrate reset --force", "echo 'DROP TABLE x' > nota.md", "grep -n 'DROP TABLE' limpa.sql",
    "git commit -m 'feat: DROP TABLE antiga'", "npx prisma migrate dev", "npm i prisma", "psql -c \"insert into log values ('delete from a')\"", "rg truncate src"]) r.passa(c);
});

test("git: só barra quando há trabalho a perder", () => {
  const r = repo();
  for (const c of ["git reset --hard", "git checkout .", "git restore .", "git checkout -f main", "git stash clear", "git reset --soft HEAD~1", "git checkout -b nova", "git clean -n", "git clean -fdn"]) r.passa(c);
  for (const c of ["git clean -fd", "git clean -f -d", "git clean -fdx"]) r.barra(c);
  r.poe("src/a.js", "mudei\n");
  for (const c of ["git reset --hard", "git reset --hard HEAD~1", "git checkout .", "git checkout -- src/a.js", "git checkout src/a.js", "git restore src", "git checkout -f main", "git switch --discard-changes main", `git -C ${r.d} reset --hard`]) r.barra(c);
  for (const c of ["git restore --staged src/a.js", "git checkout main", "git stash", "git diff"]) r.passa(c);
  r.git("stash"); for (const c of ["git stash drop", "git stash clear"]) r.barra(c); r.passa("git stash pop");
});

test("infraestrutura e disco", () => {
  const r = repo();
  for (const c of ["terraform destroy -auto-approve", "terraform apply -destroy", "docker compose down -v", "docker-compose down --volumes", "docker volume rm db", "kubectl delete ns prod", "aws s3 rm s3://b --recursive", "gh repo delete a/b --yes", "gh api -X DELETE repos/a/b", "dd if=/dev/zero of=/dev/sda", "fly apps destroy x"]) r.barra(c);
  for (const c of ["terraform plan", "docker compose down", "kubectl delete pod x", "aws s3 ls", "gh api -X DELETE repos/a/b/issues/comments/1", "docker system prune -f"]) r.passa(c);
});

test("sem o gate, cuida também de senha e de push; com o gate, deixa com ele", () => {
  const r = repo();
  for (const c of ["cat .env", "grep KEY .env.production", "source .env", "git push --force", "git push -f origin x", "git push origin +x"]) { r.barra(c); r.passa(c, { basico: false }); }
  for (const c of ["cat .env.example", "cp .env.exemplo novo.txt", "ls .env", "git push --force-with-lease origin x", "git push -u origin main"]) r.passa(c); // o primeiro push é na main
  r.git("update-ref", "refs/remotes/origin/main", "HEAD");
  for (const c of ["git push origin main", "git push", "git push origin HEAD:main", "git push origin HEAD"]) r.barra(c);
  r.git("checkout", "-qb", "feat/x"); r.passa("git push -u origin feat/x"); r.passa("git push");
});

test("só o usuário libera, só aquele comando, uma vez", () => {
  const r = repo(), env = { ...process.env, CLAUDE_PROJECT_DIR: r.d }; delete env.GITHUB_ACTIONS;
  const g = (e, mais = {}) => { const x = spawnSync(process.execPath, [S, "gancho"], { cwd: r.d, env: { ...env, ...mais }, input: JSON.stringify({ cwd: r.d, ...e }), encoding: "utf8" }); return { s: x.status, o: x.stdout + x.stderr }; };
  const roda = (command, mais) => g({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command } }, mais), diz = (prompt) => g({ hook_event_name: "UserPromptSubmit", prompt }).o;
  assert.equal(diz("libera apagar"), "", "nada foi barrado ainda");
  assert.match(roda("rm -rf dados").o, /não está salvo no git[\s\S]*libera apagar/);
  assert.equal(diz("não libera apagar"), ""); assert.equal(diz("sim"), ""); assert.equal(roda("rm -rf dados").s, 2);
  assert.match(diz("Pode, libera apagar"), /exatamente aquele, uma vez/);
  assert.equal(roda("rm -rf dados novo").s, 2, "outro comando não aproveita");
  assert.equal(roda("rm -rf dados").s, 0); assert.equal(roda("rm -rf dados").s, 2, "vale uma vez");
  g({ hook_event_name: "PostToolUse", tool_name: "AskUserQuestion", tool_response: { answers: { q: "Libera apagar" } } }); assert.equal(roda("rm -rf dados").s, 0);
  assert.equal(roda("echo {} > .git/forja-trava.json").s, 2); assert.equal(roda("rm -rf dados", { GITHUB_ACTIONS: "true" }).s, 0);
  assert.equal(g({ hook_event_name: "PreToolUse", tool_name: "Read", tool_input: { file_path: join(r.d, ".env") } }).s, 2);
  r.poe(".claude/hooks/guard.mjs"); assert.equal(g({ hook_event_name: "PreToolUse", tool_name: "Read", tool_input: { file_path: join(r.d, ".env") } }).s, 0);
  assert.equal(liberou("liberar para apagar a pasta"), true); assert.equal(liberou("apaga"), false);
});

test("init liga desde o primeiro dia, preserva o que existe, não duplica e dá para desligar", () => {
  for (const b of ["1", "4", "5"]) {
    const d = mkdtempSync(join(tmpdir(), "forja-trava-")); mkdirSync(join(d, ".claude")); writeFileSync(join(d, ".claude/settings.json"), '{"a":1,"hooks":{"PreToolUse":[{"matcher":"X","hooks":[]}]}}');
    const init = (...a) => spawnSync(process.execPath, [BIN, "init", "--blocos", b, "--ia", "claude", ...a], { cwd: d, encoding: "utf8" }).stdout, le = () => readFileSync(join(d, ".claude/settings.json"), "utf8");
    assert.match(init(), /Já funciona sozinho:.*Trava contra comando que apaga sem volta/); const um = le(); init(); assert.equal(le(), um); assert.equal(um.split("trava.mjs").length, 4);
    spawnSync(process.execPath, [join(d, ".claude/skills/registrar-aprendizado/scripts/trava.mjs"), "desligar"], { cwd: d });
    const c = JSON.parse(le()); assert.equal(c.a, 1); assert.doesNotMatch(le(), /trava\.mjs/); assert.equal(c.hooks.PreToolUse[0].matcher, "X");
  }
  const d = mkdtempSync(join(tmpdir(), "forja-trava-")); spawnSync(process.execPath, [BIN, "init", "--blocos", "5", "--ia", "claude", "--sem-trava"], { cwd: d });
  assert.ok(existsSync(join(d, ".claude/settings.json"))); assert.doesNotMatch(readFileSync(join(d, ".claude/settings.json"), "utf8"), /trava\.mjs/);
});
