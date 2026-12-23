#!/usr/bin/env node
// gravar-demo · abre as telas do roteiro, tira os prints e (no modo depois) grava o vídeo.
// Uso: node demo/gravar.mjs --roteiro demo-saida/roteiro.json --url <base> --modo antes|depois --saida demo-saida
// Sem IA e sem janela: Playwright headless. Login: DEMO_SESSAO com o storageState do Playwright
// em base64 (gerado uma vez com `npx playwright codegen --save-storage=auth.json <url>`).
// Instalado pela skill gravar-demo do kit Forja.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";

const a = {};
for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].slice(2)] = process.argv[i + 1];
const roteiro = JSON.parse(readFileSync(a.roteiro, "utf8"));
const modo = a.modo === "antes" ? "antes" : "depois";
const saida = a.saida ?? "demo-saida";
const base = String(a.url).replace(/\/$/, "");
const { largura = 1280, altura = 720 } = roteiro.tamanho ?? {};
mkdirSync(saida, { recursive: true });

// Cursor visível e barra de legenda, desenhados na própria página (somem nos prints).
const enfeites = () => {
  const montar = () => {
    if (document.getElementById("__forja")) return;
    const s = document.createElement("style");
    s.textContent = `#__forja-cursor{position:fixed;z-index:2147483647;width:18px;height:18px;border-radius:50%;
      background:rgba(255,80,40,.85);border:2px solid #fff;box-shadow:0 0 0 2px rgba(0,0,0,.25);pointer-events:none;
      transform:translate(-50%,-50%);transition:left .05s,top .05s;left:-50px;top:-50px}
      #__forja-legenda{position:fixed;z-index:2147483646;left:50%;bottom:28px;transform:translateX(-50%);max-width:80%;
      padding:10px 18px;border-radius:10px;background:rgba(20,20,28,.88);color:#fff;font:600 20px/1.3 system-ui,sans-serif;
      text-align:center;pointer-events:none}
      #__forja-legenda:empty{display:none}
      .__forja-destaque{outline:3px solid #ff5028 !important;outline-offset:3px !important;border-radius:4px}`;
    const box = document.createElement("div");
    box.id = "__forja";
    box.innerHTML = '<div id="__forja-cursor"></div><div id="__forja-legenda"></div>';
    document.documentElement.append(s, box);
    addEventListener("mousemove", (e) => {
      const c = document.getElementById("__forja-cursor");
      if (c) { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }
    }, true);
  };
  window.__forjaLegenda = (t) => { montar(); document.getElementById("__forja-legenda").textContent = t || ""; };
  window.__forjaEsconder = (v) => { montar(); document.getElementById("__forja").style.display = v ? "none" : ""; };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", montar); else montar();
};

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
async function carregar(page, url) {
  const r = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
  await page.waitForLoadState("networkidle", { timeout: 10_000 }).catch(() => {});
  return r;
}
async function legenda(page, texto) { await page.evaluate((t) => window.__forjaLegenda?.(t), texto).catch(() => {}); }
// Animação parada, cursor de texto escondido e máscara no que muda sozinho (data, avatar): sem isso, a
// comparação pixel a pixel acusa diferença onde não há.
async function print(page, arquivo, mascaras = []) {
  await page.evaluate(() => document.fonts?.ready.then(() => true)).catch(() => {});
  await page.evaluate(() => window.__forjaEsconder?.(true)).catch(() => {});
  await page.screenshot({ path: join(saida, arquivo), animations: "disabled", caret: "hide", maskColor: "#c9c9d1", mask: [...(roteiro.mascaras ?? []), ...mascaras].map((s) => page.locator(s)) });
  await page.evaluate(() => window.__forjaEsconder?.(false)).catch(() => {});
}
async function apontar(page, alvo) {
  const el = page.locator(alvo).first();
  await el.scrollIntoViewIfNeeded({ timeout: 5_000 });
  const b = await el.boundingBox();
  if (b) await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 18 });
  await el.evaluate((n) => { n.classList.add("__forja-destaque"); setTimeout(() => n.classList.remove("__forja-destaque"), 1500); }).catch(() => {});
  return el;
}

// Passos que a tela pode ter no demo/config.json (só no modo depois, no vídeo).
async function passo(page, p) {
  switch (p.acao) {
    case "clicar": await (await apontar(page, p.alvo)).click(); break;
    case "digitar": { const el = await apontar(page, p.alvo); await el.click(); await page.keyboard.type(String(p.texto ?? ""), { delay: 40 }); break; }
    case "selecionar": await (await apontar(page, p.alvo)).selectOption(p.valor); break;
    case "passar": await apontar(page, p.alvo); break;
    case "esperar": p.alvo ? await page.locator(p.alvo).first().waitFor({ timeout: 15_000 }) : await pausa(p.ms ?? 1000); break;
    case "rolar": await page.mouse.wheel(0, p.px ?? 600); await pausa(600); break;
    case "legenda": await legenda(page, p.texto); break;
    case "print": await print(page, `depois-${p.nome ?? Date.now()}.png`); break;
    default: throw new Error(`ação desconhecida: ${p.acao}`);
  }
  await pausa(p.pausa ?? 700);
}

const contexto = {
  viewport: { width: largura, height: altura },
  deviceScaleFactor: 1,
  locale: "pt-BR",
  ...(modo === "depois" ? { recordVideo: { dir: join(saida, "bruto"), size: { width: largura, height: altura } } } : {}),
};
if (process.env.DEMO_SESSAO) {
  // Fora da pasta de saída, para nunca ir junto no artefato.
  const sessao = join(tmpdir(), `forja-sessao-${process.pid}.json`);
  writeFileSync(sessao, Buffer.from(process.env.DEMO_SESSAO, "base64"), { mode: 0o600 });
  contexto.storageState = sessao;
}

const browser = await chromium.launch();
const ctx = await browser.newContext(contexto);
await ctx.addInitScript(enfeites);
const page = await ctx.newPage();
const erros = [];
page.on("pageerror", (e) => erros.push(`erro de JS: ${e.message}`.slice(0, 300)));
page.on("console", (m) => m.type() === "error" && erros.push(`console: ${m.text()}`.slice(0, 300)));
page.on("response", (r) => r.status() >= 500 && erros.push(`HTTP ${r.status()} em ${new URL(r.url()).pathname}`));

const inicio = Date.now();
const telas = [];
for (const [i, t] of roteiro.telas.entries()) {
  const n = i + 1, item = { n, nome: t.nome, rota: t.rota, legenda: t.legenda };
  try {
    const r = await carregar(page, base + t.rota);
    item.status = r?.status() ?? 0;
    if (modo === "depois") {
      item.marca_ms = Date.now() - inicio;
      await legenda(page, t.legenda);
    }
    await pausa(1200);
    await print(page, `${modo}-${n}.png`, t.mascaras);
    item.print = `${modo}-${n}.png`;
    if (modo === "depois") {
      for (const p of t.passos ?? []) {
        try { await passo(page, p); } catch (e) { item.falhas = [...(item.falhas ?? []), `${p.acao} ${p.alvo ?? ""}: ${e.message.split("\n")[0]}`]; }
      }
      if (!(t.passos ?? []).length) { await page.mouse.wheel(0, 500); await pausa(900); await page.mouse.wheel(0, -500); }
      await pausa(1200);
    }
  } catch (e) {
    item.erro = e.message.split("\n")[0];
  }
  telas.push(item);
}
await legenda(page, "");
await ctx.close();
await browser.close();

if (modo === "depois") {
  const bruto = readdirSync(join(saida, "bruto")).find((f) => f.endsWith(".webm"));
  if (bruto) renameSync(join(saida, "bruto", bruto), join(saida, "video.webm"));
}
writeFileSync(join(saida, `resultado-${modo}.json`), JSON.stringify({ modo, url: base, telas, erros: [...new Set(erros)].slice(0, 20) }, null, 2));
console.log(`${modo}: ${telas.length} tela(s), ${erros.length} erro(s) no navegador.`);
