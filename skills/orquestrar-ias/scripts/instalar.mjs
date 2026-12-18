#!/usr/bin/env node
// Instala a skill orquestrar-ias para as três IAs de uma vez.
//   ~/.claude/skills/orquestrar-ias   -> Claude Code (/orquestrar-ias)
//   ~/.agents/skills/orquestrar-ias   -> Codex ($orquestrar-ias) e Antigravity CLI (/orquestrar-ias)
// Uso: node scripts/instalar.mjs [--so claude|agents] [--simular]
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";

const origem = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const a = process.argv.slice(2);
const so = a.includes("--so") ? a[a.indexOf("--so") + 1] : null;
const simular = a.includes("--simular");
const destinos = [
  ["claude", join(homedir(), ".claude", "skills", "orquestrar-ias")],
  ["agents", join(homedir(), ".agents", "skills", "orquestrar-ias")],
].filter(([k]) => !so || k === so);

for (const [k, d] of destinos) {
  if (resolve(d) === origem) { console.log(`= ${d} (já é a origem)`); continue; }
  const ja = existsSync(d);
  if (!simular) { mkdirSync(dirname(d), { recursive: true }); cpSync(origem, d, { recursive: true, force: true }); }
  console.log(`${ja ? "↻ atualizado" : "+ instalado"} ${d}${simular ? " (simulação)" : ""}`);
}
console.log("\nPróximo passo: node " + join(destinos[0]?.[1] ?? origem, "scripts", "orquestra.mjs") + " detectar");
