// Funções puras do gerador de PowerPoint (sem Firebase, testáveis no Node).

/** Slide do ministério: 16:9, 20 × 11,25 polegadas (igual ao PPT de referência). */
export const SLIDE = Object.freeze({ w: 20, h: 11.25 });

const LOCAIS = new Set(["localhost", "127.0.0.1"]);

/**
 * Endereço da API do gerador. Em teste local (localhost) dá para apontar para o servidor-dev:
 * localStorage.slidesApiBase = "http://localhost:18090"
 */
export function resolverApiBase(apiBase = "", local = { hostname: "", storage: null }) {
  const override = LOCAIS.has(local.hostname) ? local.storage?.getItem?.("slidesApiBase") : "";
  return String(override || apiBase || "").replace(/\/+$/, "");
}

export function normalizarBusca(texto = "") {
  return String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Filtra a lista de músicas pelo título/subtítulo, sem diferenciar acentos e maiúsculas. */
export function filtrarMusicas(lista = [], termo = "") {
  const t = normalizarBusca(termo);
  if (!t) return lista.slice();
  const partes = t.split(" ");
  return lista.filter((m) => {
    const alvo = normalizarBusca(`${m.titulo || ""} ${m.subtitulo || ""}`);
    return partes.every((p) => alvo.includes(p));
  });
}

const arred = (n) => Math.round(n * 1000) / 1000;

/** Caixa em polegadas → posição em % do slide (para desenhar na prévia). */
export function caixaEmPercentual(c) {
  return { left: (c.x / SLIDE.w) * 100, top: (c.y / SLIDE.h) * 100, width: (c.w / SLIDE.w) * 100, height: (c.h / SLIDE.h) * 100 };
}

/** Mantém a caixa com tamanho mínimo e com pelo menos um pedaço dentro do slide. */
export function limitarCaixa(c, minimo = 0.5) {
  const w = Math.min(Math.max(Number(c.w) || minimo, minimo), SLIDE.w * 2);
  const h = Math.min(Math.max(Number(c.h) || minimo, minimo), SLIDE.h * 2);
  const x = Math.min(Math.max(Number(c.x) || 0, -w + minimo), SLIDE.w - minimo);
  const y = Math.min(Math.max(Number(c.y) || 0, -h + minimo), SLIDE.h - minimo);
  return { x: arred(x), y: arred(y), w: arred(w), h: arred(h) };
}

/** Arrastar (mover) ou puxar o canto (redimensionar), com deslocamento em pixels da prévia. */
export function ajustarCaixa(c, { dxPx = 0, dyPx = 0, larguraPx = 1, modo = "mover" }) {
  const k = SLIDE.w / Math.max(1, larguraPx); // polegadas por pixel
  if (modo === "redimensionar") return limitarCaixa({ ...c, w: c.w + dxPx * k, h: c.h + dyPx * k });
  return limitarCaixa({ ...c, x: c.x + dxPx * k, y: c.y + dyPx * k });
}

/** Tamanho em pontos → pixels na prévia (o slide tem 20 pol = 1440 pt de largura). */
export function pontosParaPixels(pontos, larguraPx) {
  return (Number(pontos) || 0) * (larguraPx / (SLIDE.w * 72));
}

export function porcentagem(feitas = 0, total = 0) {
  if (!total) return 0;
  return Math.max(0, Math.min(100, Math.round((feitas / total) * 100)));
}
