import test from "node:test";
import assert from "node:assert/strict";
import { SLIDE, resolverApiBase, filtrarMusicas, caixaEmPercentual, ajustarCaixa, limitarCaixa, pontosParaPixels, porcentagem } from "../assets/js/lib/slides-tools.js";

const armazenamento = (valor) => ({ getItem: () => valor });

test("gerador: endereço da API; override só em localhost", () => {
  assert.equal(resolverApiBase("https://galeria-api.ministerioseven.site/", { hostname: "andrewlindolfo.github.io", storage: armazenamento("http://localhost:18090") }), "https://galeria-api.ministerioseven.site");
  assert.equal(resolverApiBase("https://x", { hostname: "localhost", storage: armazenamento("http://localhost:18090") }), "http://localhost:18090");
  assert.equal(resolverApiBase("https://x", { hostname: "localhost", storage: armazenamento(null) }), "https://x");
});

test("gerador: busca de músicas sem acento e por partes", () => {
  const lista = [{ id: "1", titulo: "A Bênção" }, { id: "2", titulo: "A Melhor Aventura", subtitulo: "Desbravadores" }, { id: "3", titulo: "Em Tuas Mãos" }];
  assert.deepEqual(filtrarMusicas(lista, "bencao").map((m) => m.id), ["1"]);
  assert.deepEqual(filtrarMusicas(lista, "aventura melhor").map((m) => m.id), ["2"]);
  assert.deepEqual(filtrarMusicas(lista, "desbrav").map((m) => m.id), ["2"]);
  assert.equal(filtrarMusicas(lista, "  ").length, 3);
});

test("gerador: caixa em % do slide 20 × 11,25", () => {
  assert.deepEqual(caixaEmPercentual({ x: 0, y: 0, w: SLIDE.w, h: SLIDE.h }), { left: 0, top: 0, width: 100, height: 100 });
  const p = caixaEmPercentual({ x: 2, y: 2.25, w: 10, h: 5.625 });
  assert.equal(p.left, 10); assert.equal(p.top, 20); assert.equal(p.width, 50); assert.equal(p.height, 50);
});

test("gerador: arrastar e redimensionar na prévia", () => {
  const c = { x: 0.4, y: 0, w: 14.4, h: 11.25 };
  // prévia de 1000 px de largura: 50 px = 1 polegada
  assert.deepEqual(ajustarCaixa(c, { dxPx: 50, dyPx: 0, larguraPx: 1000 }), { x: 1.4, y: 0, w: 14.4, h: 11.25 });
  assert.deepEqual(ajustarCaixa(c, { dxPx: -100, dyPx: -50, larguraPx: 1000, modo: "redimensionar" }), { x: 0.4, y: 0, w: 12.4, h: 10.25 });
  // não some do slide nem fica menor que meia polegada
  const longe = limitarCaixa({ x: 50, y: 50, w: 0.1, h: 0.1 });
  assert.ok(longe.x < SLIDE.w && longe.y < SLIDE.h && longe.w === 0.5 && longe.h === 0.5);
});

test("gerador: pontos → pixels e porcentagem da barra", () => {
  assert.equal(pontosParaPixels(72, 1440), 72);
  assert.equal(pontosParaPixels(88, 720), 44);
  assert.equal(porcentagem(1, 3), 33);
  assert.equal(porcentagem(0, 0), 0);
  assert.equal(porcentagem(5, 3), 100);
});
