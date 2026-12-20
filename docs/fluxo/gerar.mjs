#!/usr/bin/env node
// Refaz as imagens de fluxo a partir do HTML: docs/fluxo/forja.html → docs/forja-fluxo.png e
// skills/<nome>/fluxo.html → skills/<nome>/fluxo.png. Mexeu no HTML (ou entrou skill nova)? Rode:
//   node docs/fluxo/gerar.mjs            (todas)
//   node docs/fluxo/gerar.mjs gravar-demo   (só a imagem dessa skill; "forja" = só a geral)
// Precisa do Playwright: `npx -y playwright install chromium` uma vez, e `npm i --no-save playwright`.
import { existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const so = process.argv[2];
const alvos = [];
if (!so || so === "forja") alvos.push([join(RAIZ, "docs/fluxo/forja.html"), join(RAIZ, "docs/forja-fluxo.png")]);
for (const s of readdirSync(join(RAIZ, "skills"))) {
  const html = join(RAIZ, "skills", s, "fluxo.html");
  if (existsSync(html) && (!so || so === s)) alvos.push([html, join(RAIZ, "skills", s, "fluxo.png")]);
}

let chromium;
try { ({ chromium } = await import("playwright")); } catch {
  console.error("Falta o Playwright: npm i --no-save playwright && npx playwright install chromium");
  process.exit(1);
}
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 720, height: 800 }, deviceScaleFactor: 3 });
for (const [html, png] of alvos) {
  await page.goto(pathToFileURL(html).href, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: png, fullPage: true });
  console.log(`${png.slice(RAIZ.length + 1)} (de ${html.slice(RAIZ.length + 1)})`);
}
await browser.close();
