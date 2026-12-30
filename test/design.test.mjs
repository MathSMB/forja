import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { contraste, html, validar } from "../skills/design/scripts/design.mjs";

const exemplo = JSON.parse(readFileSync("skills/design/references/direcoes.md", "utf8").match(/```json\n([\s\S]*?)```/)[1]).direcoes[0];
const varia = (id, titulo, raio, densidade, cores = {}) => ({ ...structuredClone(exemplo), id, nome: id, raio, densidade, tipografia: { ...exemplo.tipografia, titulo }, cores: { ...exemplo.cores, ...cores } });
const escuro = { fundo: "#101418", superficie: "#1b2127", texto: "#f2f4f6", textoSuave: "#b3bcc5", primaria: "#ffd23f", sobrePrimaria: "#101418", bordaCampo: "#8a949e", foco: "#7cc4ff", erro: "#ff9a8f", sucesso: "#7fdca0" };
const cinco = () => ({ referencia: "", clienteRecebe: "", direcoes: [structuredClone(exemplo), varia("b", "Archivo", 12, "media"), varia("c", "Space Mono", 20, "compacta"), varia("d", "Oswald", 0, "compacta", escuro), varia("e", "Lora", 8, "media", { ...escuro, primaria: "#ff7ab6" })] });

test("design: contraste segue a conta do WCAG", () => {
  assert.equal(contraste("#000000", "#ffffff").toFixed(1), "21.0");
  assert.equal(contraste("#767676", "#ffffff").toFixed(2), "4.54");
});

test("design: aceita 5 diferentes; recusa contraste baixo, parecidas, quantidade errada e campo faltando", () => {
  assert.deepEqual(validar(cinco()), []);
  const m = (f) => { const d = cinco(); f(d.direcoes); return validar(d).join("\n"); };
  assert.match(m((d) => { d[0].cores.textoSuave = "#aaaaaa"; }), /textoSuave sobre fundo tem contraste/);
  assert.match(m((d) => { d[1] = { ...structuredClone(d[0]), id: "b", cores: { ...d[0].cores, primaria: "#7a1fa2" } }; }), /parecidas demais: só muda cor principal/);
  assert.match(m((d) => d.pop()), /são 5 direções; há 4/);
  assert.match(m((d) => { delete d[2].conceito; d[3].telas = []; }), /falta "conceito"[\s\S]*falta "telas"/);
  assert.match(m((d) => { d[1].id = d[0].id; }), /repetido/);
  assert.deepEqual(validar({}), ['falta a lista "direcoes"']);
});

test("design: html escapa o texto; escolher gera tokens e documento sem sobrescrever", () => {
  const x = cinco(); x.direcoes[0].conceito = "<script>alert(1)</script>";
  assert.doesNotMatch(html(x), /<script>/);
  const d = mkdtempSync(join(tmpdir(), "forja-design-")), r = (...a) => spawnSync(process.execPath, [resolve("skills/design/scripts/design.mjs"), ...a], { cwd: d, encoding: "utf8" });
  writeFileSync(join(d, "d.json"), JSON.stringify(cinco()));
  assert.equal(r("validar", "d.json").status, 0);
  assert.equal(r("escolher", "d.json", "nao-tem").status, 1);
  assert.equal(r("escolher", "d.json", "d").status, 0);
  const t = JSON.parse(readFileSync(join(d, "design/tokens.json"), "utf8"));
  assert.deepEqual(t.cor.primaria, { $type: "color", $value: "#ffd23f" }); assert.equal(t.espaco[2].$value, "8px");
  assert.match(readFileSync(join(d, "docs/design-system.md"), "utf8"), /Oswald[\s\S]*Lista de visitas/);
  assert.match(r("escolher", "d.json", "b").stderr, /já existe/);
});

test("design: com referência, 3 partem dela; o que o cliente recebe tem protótipo em todas", () => {
  const e = (f) => { const x = cinco(); for (const d of x.direcoes) { delete d.daReferencia; delete d.documento; } f(x); return validar(x).join("\n"); };
  assert.match(e((x) => { delete x.referencia; delete x.clienteRecebe; }), /falta "referencia"[\s\S]*falta "clienteRecebe"/);
  assert.match(e((x) => { x.referencia = "foto.png"; x.direcoes[0].daReferencia = x.direcoes[1].daReferencia = "topo"; }), /só 2 direção/);
  assert.equal(e((x) => { x.referencia = "foto.png"; for (const d of x.direcoes.slice(0, 3)) d.daReferencia = "topo"; }), "");
  assert.match(e((x) => { x.clienteRecebe = "PDF"; }), /b: falta "documento"/);
  const x = cinco(); x.clienteRecebe = "Orçamento em PDF"; for (const d of x.direcoes) d.documento = "direcoes/o.html";
  assert.match(html(x), /O que o cliente recebe:<\/b> <a/);
  const d = mkdtempSync(join(tmpdir(), "forja-design-"));
  writeFileSync(join(d, "d.json"), JSON.stringify(x));
  assert.equal(spawnSync(process.execPath, [resolve("skills/design/scripts/design.mjs"), "escolher", "d.json", "b"], { cwd: d }).status, 0);
  assert.match(readFileSync(join(d, "docs/design-system.md"), "utf8"), /## O que o cliente final recebe\n\nOrçamento em PDF/);
});
