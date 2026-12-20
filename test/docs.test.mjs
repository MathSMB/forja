import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const indice = readFileSync("docs/README.md", "utf8");
const secoes = ["## Para que serve", "## Quando usar", "## Como funciona", "## Exemplo", "## Conversa com outras skills", "## Para saber mais"];

test("toda skill tem página em docs/skills e link no índice", () => {
  for (const s of readdirSync("skills")) {
    const pagina = join("docs/skills", `${s}.md`);
    assert.ok(existsSync(pagina), `falta ${pagina} (copie docs/skills/_modelo.md)`);
    assert.ok(indice.includes(`](skills/${s}.md)`), `falta ${s} no índice docs/README.md`);
  }
});

test("toda página de skill tem as seções do modelo", () => {
  for (const f of readdirSync("docs/skills").filter((f) => f.endsWith(".md") && f !== "_modelo.md")) {
    const texto = readFileSync(join("docs/skills", f), "utf8");
    for (const s of secoes) assert.ok(texto.includes(s), `${f} não tem a seção "${s}"`);
  }
});

test("toda skill aparece na imagem geral do fluxo (docs/fluxo/forja.html)", () => {
  const html = readFileSync("docs/fluxo/forja.html", "utf8");
  for (const s of readdirSync("skills"))
    assert.ok(html.includes(s), `${s} não está em docs/fluxo/forja.html (ponha e rode node docs/fluxo/gerar.mjs)`);
  assert.ok(existsSync("docs/forja-fluxo.png"), "falta docs/forja-fluxo.png (rode node docs/fluxo/gerar.mjs)");
  assert.ok(readFileSync("README.md", "utf8").includes("docs/forja-fluxo.png"));
  assert.ok(indice.includes("(forja-fluxo.png)"));
});

test("skill com imagem de fluxo mostra a imagem na página dela", () => {
  for (const s of readdirSync("skills")) {
    if (existsSync(join("skills", s, "fluxo.html")))
      assert.ok(existsSync(join("skills", s, "fluxo.png")), `falta skills/${s}/fluxo.png (rode node docs/fluxo/gerar.mjs ${s})`);
    if (existsSync(join("skills", s, "fluxo.png")))
      assert.ok(readFileSync(join("docs/skills", `${s}.md`), "utf8").includes(`](../../skills/${s}/fluxo.png)`), `docs/skills/${s}.md não mostra o fluxo.png`);
  }
});
