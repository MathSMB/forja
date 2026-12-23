// Feature flags: cadastro, liga e desliga no ramo, flag suspeita do alerta e a medição depois dela.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { conferir, ligada, mudar, recentes } from "../skills/deploy/templates/repo/deploy/flags.mjs";
import { flagsVencidas } from "../skills/observabilidade/templates/repo/observabilidade/flags-vencidas.mjs";

const semBash = process.platform === "win32" || spawnSync("jq", ["--version"]).status !== 0;
const nova = () => mkdtempSync(join(tmpdir(), "forja-flags-"));
const F = (nome, o = {}) => ({ nome, descricao: "x", dono: "ana", criada: "2026-01-01", remover_ate: "2099-01-01", ...o });
const on = { state: "ENABLED", variants: { on: true, off: false }, defaultVariant: "on" }, off = { ...on, defaultVariant: "off" };

test("flags: cadastro exige dono e data, e acha as vencidas", () => {
  assert.deepEqual(conferir({ flags: [F("a"), F("b", { permanente: true, remover_ate: undefined })] }), { erros: [], vencidas: [] });
  assert.match(conferir({ flags: [F("a b"), F("c", { dono: "" }), F("d", { remover_ate: "2026-02-31" }), F("d")] }).erros.join("\n"), /nome só com[\s\S]*falta "dono"[\s\S]*remover_ate[\s\S]*repetido/);
  assert.deepEqual(conferir({ flags: [F("velha", { remover_ate: "2026-12-22" }), F("hoje", { remover_ate: "2026-12-23" })] }, "2026-12-23").vencidas.map((f) => f.nome), ["velha"]);
  assert.match(flagsVencidas([F("velha", { remover_ate: "2026-12-01" }), F("b")], "2026-12-23T10:00:00Z")[0], /1 feature flag.*velha \(ana, desde 01\/12\/2026\)/);
  assert.deepEqual(flagsVencidas([]), []);
});

test("flags: desligar vale para todos (tira o público) e respeita os nomes das variantes", () => {
  const publico = { ...off, targeting: { fractional: [["on", 10], ["off", 90]] } };
  assert.equal(ligada(publico), true); assert.equal(ligada(mudar({ flags: { a: publico } }, "a", false).flags.a), false);
  assert.equal(mudar({ flags: { a: { state: "ENABLED", variants: { sim: true, nao: false }, defaultVariant: "sim" } } }, "a", false).flags.a.defaultVariant, "nao");
  assert.equal(ligada(mudar({}, "nova", true).flags.nova), true);
  assert.throws(() => mudar({ flags: { a: { variants: { azul: "#00f" }, defaultVariant: "azul" } } }, "a", false), /não tem variante/);
  assert.deepEqual(recentes({ flags: { a: on, b: off } }, { flags: { a: on, b: on, c: on, d: off } }), ["b", "c"]);
});

function projeto({ flags = {}, cadastro = [F("nova"), F("velha")], ramo = null, passado = null } = {}) {
  const d = nova(), bin = nova(), db = join(bin, "db.json"), out = join(bin, "out");
  cpSync(resolve("skills/deploy/templates/repo/deploy"), join(d, "deploy"), { recursive: true });
  const c = JSON.parse(readFileSync(join(d, "deploy/config.json"), "utf8")); c.flags = { ...c.flags, ativo: true, ...flags }; writeFileSync(join(d, "deploy/config.json"), JSON.stringify(c));
  mkdirSync(join(d, "flags")); writeFileSync(join(d, "flags/flags.json"), JSON.stringify({ flags: cadastro }));
  writeFileSync(db, JSON.stringify({ ramo, passado, log: [] }));
  writeFileSync(join(bin, "gh"), `#!/usr/bin/env node
const fs=require("fs"),a=process.argv.slice(2),b=JSON.parse(fs.readFileSync(${JSON.stringify(db)}));
const fim=(v)=>{fs.writeFileSync(${JSON.stringify(db)},JSON.stringify(b));if(v!==undefined)console.log(JSON.stringify(v));process.exit(0)},nao=()=>{console.error("gh: Not Found (HTTP 404)");process.exit(1)};
const arq=(e,sha)=>e?fim({sha,content:Buffer.from(JSON.stringify(e)).toString("base64")}):nao();
if(a[0]!=="api"){b.log.push(a);fim(a[1]==="list"?[]:undefined)}
const m=a[2],p=a[3].replace("repos/o/r/",""),c=a.includes("--input")?JSON.parse(fs.readFileSync(0,"utf8")):null;
if(p==="contents/flags.json?ref=forja-flags")arq(b.ramo,"s1"); if(p==="contents/flags.json?ref=velho")arq(b.passado,"s0");
if(p.startsWith("commits?"))b.ramo?fim(b.passado?[{sha:"velho"}]:[]):nao();
if(p==="contents/flags.json"&&m==="PUT"){if(c.sha!=="s1"||c.branch!=="forja-flags")process.exit(1);b.ramo=JSON.parse(Buffer.from(c.content,"base64"));b.msg=c.message;fim({})}
if(p==="git/trees"){b.ramo=JSON.parse(c.tree[0].content);fim({sha:"t"})} if(p==="git/commits"){b.pais=c.parents;fim({sha:"c"})} if(p==="git/refs"){b.ref=c.ref;fim({})}
console.error("rota?",m,p);process.exit(1);\n`); chmodSync(join(bin, "gh"), 0o755);
  writeFileSync(join(bin, "curl"), `#!/usr/bin/env bash\necho "$@" >> ${bin}/curl.log\ncat >> ${bin}/curl.log\n`); chmodSync(join(bin, "curl"), 0o755);
  return (args, env = {}) => {
    writeFileSync(out, "");
    const r = spawnSync(process.execPath, ["deploy/flags.mjs", ...args], { cwd: d, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_REPOSITORY: "o/r", GITHUB_OUTPUT: out, ...env } });
    let curl = ""; try { curl = readFileSync(join(bin, "curl.log"), "utf8"); } catch { /* não chamou */ }
    return { r, ...JSON.parse(readFileSync(db, "utf8")), out: readFileSync(out, "utf8"), curl };
  };
}

test("flags: liga criando o ramo sem histórico; não mexe em flag sem cadastro", { skip: semBash }, () => {
  const p = projeto(); let x = p(["ligar", "nova"]);
  assert.equal(x.r.status, 0, x.r.stderr); assert.equal(ligada(x.ramo.flags.nova), true); assert.deepEqual([x.pais, x.ref], [[], "refs/heads/forja-flags"]);
  x = p(["desligar", "nova", "deu ruim"]); assert.equal(ligada(x.ramo.flags.nova), false); assert.match(x.msg, /desligar: nova\n\ndeu ruim/);
  assert.equal(p(["ligar", "fantasma"]).r.status, 1); assert.equal(p(["ligar", "a;b"]).r.status, 1);
});

test("flags: no alerta, desliga a ligada há pouco (ou a do label), nunca a antiga nem a protegida", { skip: semBash }, () => {
  const ramo = { flags: { nova: on, velha: on } }, passado = { flags: { velha: on } };
  let x = projeto({ ramo, passado })(["incidente"], { ALERTA: "Erro 5xx" });
  assert.match(x.out, /^desligadas=nova$/m); assert.deepEqual([ligada(x.ramo.flags.nova), ligada(x.ramo.flags.velha)], [false, true]);
  assert.ok(x.log.some((a) => a[0] === "issue" && a[1] === "create" && a.includes("flag-desligada")));
  assert.match(projeto({ ramo, passado })(["incidente"], { FLAG_DO_ALERTA: "velha" }).out, /^desligadas=velha$/m);
  assert.match(projeto({ ramo, passado, cadastro: [F("nova", { desligar_no_incidente: false }), F("velha")] })(["incidente"]).out, /^desligadas=$/m);
  assert.match(projeto({ ramo, passado })(["incidente"], { FLAG_DO_ALERTA: "nao-tem" }).out, /^desligadas=$/m);
  x = projeto({ ramo, passado, flags: { ativo: false } })(["incidente"]); assert.match(x.out, /^desligadas=$/m); assert.equal(ligada(x.ramo.flags.nova), true);
});

test("flags: Unleash e GrowthBook pela API, sem o token na linha de comando", { skip: semBash }, () => {
  let x = projeto({ flags: { ferramenta: "unleash" } })(["desligar", "nova"], { UNLEASH_URL: "https://u.exemplo/", UNLEASH_TOKEN: "segredo" });
  assert.equal(x.r.status, 0, x.r.stderr); const [linha, cabecalho] = x.curl.split("\n");
  assert.match(linha, /https:\/\/u\.exemplo\/api\/admin\/projects\/default\/features\/nova\/environments\/production\/off$/); assert.doesNotMatch(linha, /segredo/); assert.match(cabecalho, /segredo/);
  x = projeto({ flags: { ferramenta: "growthbook" } })(["desligar", "nova"], { GROWTHBOOK_URL: "https://g", GROWTHBOOK_TOKEN: "t" }); assert.match(x.curl, /"production":false/);
  assert.match(projeto({ flags: { ferramenta: "unleash" } })(["desligar", "nova"]).r.stderr, /faltam a URL ou o token/);
});

test("flags: só dispensa o rollback com métrica que prove que resolveu", { skip: semBash }, () => {
  const medir = (valor, { consultas = [{ nome: "5xx", consulta: "q", limite: 0.02 }], url = "http://p" } = {}) => {
    const d = nova(), bin = nova(), out = join(bin, "out"); writeFileSync(out, "");
    cpSync(resolve("skills/deploy/templates/repo/deploy"), join(d, "deploy"), { recursive: true });
    const c = JSON.parse(readFileSync(join(d, "deploy/config.json"), "utf8")); c.flags.observar_minutos = 0; c.saude.intervalo_segundos = 0; c.saude.limite_tentativas = 3; c.metricas.consultas = consultas; c.ambientes.producao.url = "http://app"; writeFileSync(join(d, "deploy/config.json"), JSON.stringify(c));
    writeFileSync(join(bin, "curl"), `#!/usr/bin/env bash\ncase "$*" in *api/v1/query*) echo '{"data":{"result":[${valor === null ? "" : `{"value":[0,"${valor}"]}`}]}}';; *) printf 200;; esac\n`); chmodSync(join(bin, "curl"), 0o755);
    writeFileSync(join(bin, "gh"), "#!/usr/bin/env bash\nexit 1\n"); chmodSync(join(bin, "gh"), 0o755);
    const r = spawnSync("bash", ["deploy/flag-resolveu.sh"], { cwd: d, encoding: "utf8", env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: join(bin, "s"), GITHUB_REPOSITORY: "o/r", PROMETHEUS_URL: url, DESLIGADAS: "nova" } });
    assert.equal(r.status, 0, r.stderr); return readFileSync(out, "utf8").match(/resolveu=(\w+)/)[1];
  };
  assert.equal(medir("0.001"), "sim"); assert.equal(medir("0.2"), "nao"); assert.equal(medir(null), "nao"); // sem dado não é prova
  assert.equal(medir("0", { consultas: [] }), "nao"); assert.equal(medir("0", { url: "" }), "nao");
});

test("flags: /deploy grava a escolha no config; sem a opção, nada de flags", { skip: semBash }, () => {
  const inst = (d, ...a) => spawnSync("bash", [resolve("skills/deploy/scripts/instalar.sh"), "--provedor", "fly", "--gatilho", "main", ...a], { cwd: d, encoding: "utf8" });
  const d = nova(); spawnSync("git", ["init", "-q", "-b", "main"], { cwd: d }); const cfg = () => JSON.parse(readFileSync(join(d, "deploy/config.json"), "utf8")).flags;
  assert.equal(inst(d).status, 0); assert.equal(cfg().ativo, false); assert.equal(spawnSync("test", ["-e", join(d, "flags")]).status, 1);
  const r = inst(d, "--flags", "unleash"); assert.equal(r.status, 0, r.stderr); assert.deepEqual([cfg().ativo, cfg().ferramenta, cfg().ramo], [true, "unleash", "forja-flags"]);
  assert.deepEqual(JSON.parse(readFileSync(join(d, "flags/flags.json"), "utf8")), { flags: [] }); assert.equal(inst(d, "--flags", "x").status, 1);
});
