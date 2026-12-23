#!/usr/bin/env node
// gravar-demo · compara, pixel a pixel, o print de cada tela do PR com a referência. Sem IA e sem dependência.
// Uso: node demo/comparar.mjs --pasta <gravação> --referencia <pasta de imagens> [--config demo/config.json]
// Referência de cada tela: <referencia>/<nome-da-tela>.png (a tela aprovada) e, sem ela, o print da principal.
// Grava comparacao.json, referencia-N.png e diferenca-N.png na pasta. Sai com 1 se alguma tela passou do limite.
// Instalado pela skill gravar-demo do kit Forja.
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, inflateSync } from "node:zlib";

const ASSINATURA = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CANAIS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const MAX_PIXELS = 40_000_000;

// PNG de 8 bits sem entrelaçamento: é o que o navegador e os programas de design exportam.
export function lerPng(buf) {
  if (!buf.subarray(0, 8).equals(ASSINATURA)) throw new Error("não é PNG");
  let largura, altura, tipo, paleta, alfa; const partes = [];
  for (let p = 8; p + 8 <= buf.length;) {
    const n = buf.readUInt32BE(p), nome = buf.toString("latin1", p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n);
    if (nome === "IHDR") {
      largura = d.readUInt32BE(0); altura = d.readUInt32BE(4); tipo = d[9];
      if (d[8] !== 8 || d[12] !== 0 || !CANAIS[tipo]) throw new Error("PNG fora do comum: exporte em 8 bits, sem entrelaçamento");
      if (!largura || !altura || largura * altura > MAX_PIXELS) throw new Error("imagem grande demais");
    } else if (nome === "PLTE") paleta = d; else if (nome === "tRNS") alfa = d; else if (nome === "IDAT") partes.push(d);
    else if (nome === "IEND") break;
    p += 12 + n;
  }
  const c = CANAIS[tipo], linha = largura * c;
  const cru = inflateSync(Buffer.concat(partes), { maxOutputLength: (linha + 1) * altura + 1 });
  if (cru.length < (linha + 1) * altura) throw new Error("PNG cortado");
  const px = Buffer.alloc(linha * altura), rgb = Buffer.alloc(largura * altura * 3);
  for (let y = 0; y < altura; y++) {
    const f = cru[y * (linha + 1)];
    for (let x = 0; x < linha; x++) {
      const i = y * linha + x, a = x >= c ? px[i - c] : 0, b = y ? px[i - linha] : 0, cc = x >= c && y ? px[i - linha - c] : 0;
      let v = cru[y * (linha + 1) + 1 + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - cc, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - cc); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : cc; }
      px[i] = v & 255;
    }
  }
  for (let i = 0; i < largura * altura; i++) { // transparência sobre branco, como a tela aparece
    const o = i * c; let r, g, b, t = 255;
    if (tipo === 3) { [r, g, b] = paleta.subarray(px[o] * 3, px[o] * 3 + 3); t = alfa?.[px[o]] ?? 255; }
    else if (c < 3) { r = g = b = px[o]; if (c === 2) t = px[o + 1]; } else { [r, g, b] = px.subarray(o, o + 3); if (c === 4) t = px[o + 3]; }
    rgb[i * 3] = 255 + ((r - 255) * t) / 255; rgb[i * 3 + 1] = 255 + ((g - 255) * t) / 255; rgb[i * 3 + 2] = 255 + ((b - 255) * t) / 255;
  }
  return { largura, altura, rgb };
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export function gravarPng({ largura, altura, rgb }) {
  const bloco = (nome, d) => {
    const m = Buffer.concat([Buffer.from(nome, "latin1"), d]), n = Buffer.alloc(4), s = Buffer.alloc(4);
    let c = 0xffffffff; for (const b of m) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
    n.writeUInt32BE(d.length); s.writeUInt32BE((c ^ 0xffffffff) >>> 0); return Buffer.concat([n, m, s]);
  };
  const cab = Buffer.alloc(13); cab.writeUInt32BE(largura); cab.writeUInt32BE(altura, 4); cab[8] = 8; cab[9] = 2;
  const cru = Buffer.alloc((largura * 3 + 1) * altura);
  for (let y = 0; y < altura; y++) rgb.copy(cru, y * (largura * 3 + 1) + 1, y * largura * 3, (y + 1) * largura * 3);
  return Buffer.concat([ASSINATURA, bloco("IHDR", cab), bloco("IDAT", deflateSync(cru)), bloco("IEND", Buffer.alloc(0))]);
}

// Conta o pixel como diferente quando a cor muda de um jeito visível (brilho pesa mais que matiz).
export function comparar(a, b, tolerancia = 0.1) {
  if (a.largura !== b.largura || a.altura !== b.altura) return { tamanho: `${a.largura}x${a.altura} contra ${b.largura}x${b.altura}` };
  const total = a.largura * a.altura, rgb = Buffer.alloc(total * 3), corte = 35215 * tolerancia * tolerancia;
  let n = 0;
  for (let i = 0; i < total; i++) {
    const o = i * 3, r = a.rgb[o] - b.rgb[o], g = a.rgb[o + 1] - b.rgb[o + 1], z = a.rgb[o + 2] - b.rgb[o + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * z, ii = 0.596 * r - 0.274 * g - 0.322 * z, q = 0.211 * r - 0.523 * g + 0.312 * z;
    if (0.5053 * y * y + 0.299 * ii * ii + 0.1957 * q * q > corte) { n++; rgb[o] = 255; rgb[o + 1] = 0; rgb[o + 2] = 80; }
    else { const v = 200 + ((0.299 * b.rgb[o] + 0.587 * b.rgb[o + 1] + 0.114 * b.rgb[o + 2]) * 55) / 255; rgb[o] = rgb[o + 1] = rgb[o + 2] = v; }
  }
  return { pct: (n / total) * 100, imagem: { largura: a.largura, altura: a.altura, rgb } };
}

export const arquivoDaTela = (nome) => `${String(nome).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.png`;

export function rodar({ pasta, referencia, cfg }) {
  const c = cfg.comparar ?? {}, ler = (f) => (existsSync(join(pasta, f)) ? JSON.parse(readFileSync(join(pasta, f), "utf8")) : null);
  if (c.ativo === false) return { ativo: false, ok: true, telas: [] };
  const depois = ler("resultado-depois.json"), antes = new Map((ler("resultado-antes.json")?.telas ?? []).map((t) => [t.n, t]));
  if (!depois) return { ativo: true, ok: false, motivo: "a gravação não terminou, então não deu para comparar", telas: [] };
  const telas = depois.telas.map((t) => {
    const daTela = (cfg.telas ?? []).find((x) => x.nome === t.nome) ?? {}, limite = daTela.limite_pct ?? c.limite_pct ?? 0.2;
    const r = { n: t.n, nome: t.nome, arquivo: arquivoDaTela(t.nome), limite };
    if (!t.print || t.status >= 400) return { ...r, ok: false, motivo: `a tela não abriu (${t.erro ?? `HTTP ${t.status}`})` };
    const aprovada = join(referencia, r.arquivo), a = antes.get(t.n);
    const base = existsSync(aprovada) ? aprovada : a?.print && a.status < 400 ? join(pasta, `antes-${t.n}.png`) : null;
    if (!base) return { ...r, ok: true, fonte: null, motivo: "sem referência: tela nova ou sem o print de antes" };
    r.fonte = base === aprovada ? "aprovada" : "principal";
    try {
      const x = comparar(lerPng(readFileSync(base)), lerPng(readFileSync(join(pasta, `depois-${t.n}.png`))), c.tolerancia);
      copyFileSync(base, join(pasta, `referencia-${t.n}.png`));
      if (x.tamanho) return { ...r, ok: false, motivo: `tamanhos diferentes (${x.tamanho})` };
      writeFileSync(join(pasta, `diferenca-${t.n}.png`), gravarPng(x.imagem));
      return { ...r, ok: x.pct <= limite, pct: Math.round(x.pct * 1000) / 1000 };
    } catch (e) { return { ...r, ok: false, motivo: `não deu para ler a imagem (${e.message})` }; }
  });
  return { ativo: true, ok: telas.every((t) => t.ok), telas };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const a = {};
  for (let i = 2; i < process.argv.length; i += 2) a[process.argv[i].slice(2)] = process.argv[i + 1];
  const cfg = JSON.parse(readFileSync(a.config ?? fileURLToPath(new URL("config.json", import.meta.url)), "utf8"));
  const r = rodar({ pasta: a.pasta, referencia: a.referencia ?? "design/referencia", cfg });
  writeFileSync(join(a.pasta, "comparacao.json"), JSON.stringify(r, null, 2));
  if (r.motivo) console.log(`✗ ${r.motivo}`);
  for (const t of r.telas) console.log(`${t.ok ? "✓" : "✗"} ${t.nome}: ${t.motivo ?? `${t.pct}% diferente da ${t.fonte === "aprovada" ? "tela aprovada" : "principal"} (limite ${t.limite}%)`}`);
  process.exitCode = r.ok ? 0 : 1;
}
