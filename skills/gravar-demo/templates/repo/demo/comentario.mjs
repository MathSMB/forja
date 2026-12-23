#!/usr/bin/env node
// gravar-demo · monta o comentário do PR com prints de antes/depois, GIF e link do vídeo.
// Uso: node demo/comentario.mjs --pasta <dir> --repo dono/nome --pr <n> --sha <sha> --ramo forja-demos [--run <url>]
// Imprime o markdown no stdout. O bloco <!-- forja-demo-dados {...} --> no fim é para IAs e
// scripts (a revisão cruzada da orquestrar-ias lê dali onde estão os prints e o vídeo).
// Instalado pela skill gravar-demo do kit Forja.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const MARCA = "<!-- forja-demo -->";
const ler = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : null);

function tabelaDaComparacao(c, pr, img) {
  const l = [`#### ${c.ok ? "🟢 Telas iguais à referência" : "🔴 Tela diferente da referência"}`, "", "| Tela | Diferença | Referência | Onde mudou |", "| --- | --- | --- | --- |"];
  for (const t of c.telas) {
    const fonte = t.fonte === "aprovada" ? "tela aprovada" : t.fonte === "principal" ? "branch principal" : "nenhuma";
    const imagens = !t.ok && t.pct !== undefined;
    l.push(`| ${t.ok ? "✅" : "❌"} **${t.nome}** | ${t.motivo ?? `${t.pct}% (limite ${t.limite}%)`} | ${imagens ? img(`referencia-${t.n}.png`, `${t.nome} referência`) + "<br>" : ""}${fonte} | ${imagens ? img(`diferenca-${t.n}.png`, `${t.nome} diferença`) : ""} |`);
  }
  if (!c.ok) l.push("", `O robô não faz o merge deste PR. **Não era para mudar?** Corrija a tela. **É de propósito?** Olhe as imagens e faça você o merge, ou guarde a tela nova como referência com \`bash demo/aceitar-tela.sh ${pr}\` e o commit no PR.`);
  return l;
}

export function montar({ repo, pr, sha, ramo, run, roteiro, antes, depois, video, gif, comparacao }) {
  const pasta = `pr-${pr}`;
  const url = (arq) => `https://github.com/${repo}/blob/${ramo}/${pasta}/${arq}?raw=true&v=${sha.slice(0, 7)}`;
  const img = (arq, alt) => `<img src="${url(arq)}" alt="${alt.replace(/"/g, "'")}" width="420">`;
  const l = [MARCA, `### 🎬 Demo do PR`, ""];
  if (!depois) {
    l.push(`⚠️ A gravação não terminou. Veja os logs${run ? ` do [workflow](${run})` : ""}.`);
    return l.join("\n");
  }
  l.push(`Gravado em \`${depois.url}\` na versão \`${sha.slice(0, 7)}\`${roteiro?.roteiroPor ? `, telas escolhidas por ${roteiro.roteiroPor.startsWith("ia") ? "IA (" + roteiro.roteiroPor.slice(3) + ")" : "regras do demo/config.json"}` : ""}.`, "");
  if (gif) l.push(`<img src="${url(gif)}" alt="demo" width="720">`, "");
  if (video) l.push(`▶️ [Vídeo em MP4](${url(video)})${run ? ` · [artefatos do workflow](${run})` : ""}`, "");
  const porN = new Map((antes?.telas ?? []).map((t) => [t.n, t]));
  l.push(antes ? "| Tela | Antes | Depois |\n| --- | --- | --- |" : "| Tela | Depois |\n| --- | --- |");
  for (const t of depois.telas) {
    const nome = `**${t.nome}**<br><code>${t.rota}</code>`;
    const d = t.print ? img(t.print, `${t.nome} depois`) : `❌ ${t.erro ?? "sem print"}`;
    if (antes) {
      const ta = porN.get(t.n);
      const a = ta?.print && ta.status < 400 ? img(ta.print, `${t.nome} antes`) : "🆕 tela nova (não existia antes)";
      l.push(`| ${nome} | ${a} | ${d} |`);
    } else l.push(`| ${nome} | ${d} |`);
  }
  if (comparacao?.ativo) l.push("", ...tabelaDaComparacao(comparacao, pr, img));
  const falhas = depois.telas.flatMap((t) => (t.falhas ?? []).map((f) => `${t.nome}: ${f}`));
  const problemas = [...falhas, ...(depois.erros ?? [])];
  if (problemas.length) {
    l.push("", `<details><summary>⚠️ ${problemas.length} aviso(s) do navegador durante a gravação</summary>`, "");
    for (const p of problemas) l.push(`- ${p.replace(/\n/g, " ")}`);
    l.push("", "</details>");
  }
  const dados = {
    ramo, pasta, sha,
    prints: depois.telas.flatMap((t) => { const a = porN.get(t.n); return [a?.print && a.status < 400 ? a.print : null, t.print].filter(Boolean); }),
    video: video ?? null, gif: gif ?? null,
    telas: depois.telas.map(({ n, nome, rota, legenda, status, erro }) => ({ n, nome, rota, legenda, status, erro })),
    avisos: problemas.length,
  };
  l.push("", `<sub>Gravado pela skill gravar-demo${roteiro?.roteiroPor?.startsWith("ia") ? "" : ", sem IA"}. Atualiza a cada push. Para baixar tudo: \`bash .agents/skills/gravar-demo/scripts/baixar-demo.sh ${pr}\`.</sub>`);
  l.push(`<!-- forja-demo-dados ${JSON.stringify(dados)} -->`);
  return l.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = {};
  for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].slice(2)] = process.argv[i + 1];
  const p = a.pasta;
  process.stdout.write(montar({
    repo: a.repo, pr: a.pr, sha: a.sha, ramo: a.ramo ?? "forja-demos", run: a.run,
    roteiro: ler(join(p, "roteiro.json")),
    antes: ler(join(p, "resultado-antes.json")),
    depois: ler(join(p, "resultado-depois.json")),
    comparacao: ler(join(p, "comparacao.json")),
    video: existsSync(join(p, "demo.mp4")) ? "demo.mp4" : null,
    gif: existsSync(join(p, "demo.gif")) ? "demo.gif" : null,
  }));
}
