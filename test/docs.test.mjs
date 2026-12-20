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
