// ADM > Modelos de slides (gerador de PowerPoint). Os modelos ficam no servidor da galeria, não no Firestore.
import { slides, observarLogin } from "../services/slides-service.js";
import { caixaEmPercentual, ajustarCaixa, limitarCaixa, pontosParaPixels } from "../lib/slides-tools.js";
import { recordAdminActivity } from "../services/admin-activity-service.js";

const $ = (s, raiz = document) => raiz.querySelector(s);
const $$ = (s, raiz = document) => Array.from(raiz.querySelectorAll(s));
const EXEMPLO = {
  caixaTitulo: ["A MELHOR AVENTURA"],
  caixaLetra: ["ANDAR COM MEU JESUS É AVENTURA", "VIVER COM ELE É ADRENALINA PURA"]
};
const estado = { modelos: [], atual: null, rascunho: null, imagens: {}, carregado: false };

function escapar(v = "") {
  return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function status(msg = "", erro = false, alvo = "#slides-status") {
  $(alvo).textContent = msg;
  $(alvo).classList.toggle("error", erro);
}
const hexCor = (v) => `#${String(v || "FFFFFF").replace(/^#/, "")}`;

// ---------- lista ----------
async function carregarLista() {
  try {
    estado.modelos = await slides.modelos(true);
    desenharLista();
  } catch (e) {
    $("#slides-lista").innerHTML = `<p>${escapar(e.message)}</p>`;
  }
}

function desenharLista() {
  const raiz = $("#slides-lista");
  if (!estado.modelos.length) { raiz.innerHTML = "<p>Nenhum modelo ainda. Importe o PowerPoint do ministério ou crie um do zero.</p>"; return; }
  raiz.innerHTML = estado.modelos.map((m) => {
    const tags = [m.ativo ? "Ativo" : "Arquivado", m.padrao ? "Padrão" : "", m.arquivos.fundo ? "Com fundo" : "Sem fundo", m.arquivos.logo ? "Com logo" : "", ...(m.arquivos.fontes || []).map((f) => `Fonte: ${f}`)].filter(Boolean);
    return `
    <article class="admin-list-card${m.ativo ? "" : " slides-arquivado"}">
      <div>
        <strong>${escapar(m.nome)}</strong>
        <p class="admin-admin-email">${escapar(m.config.fonte)} • título ${m.config.tamanhoTitulo} pt • letra ${m.config.tamanhoLetra} pt • ${m.config.linhasPorSlide} linha(s) por slide</p>
        <div class="admin-admin-tags">${tags.map((t) => `<span class="admin-admin-tag">${escapar(t)}</span>`).join("")}</div>
      </div>
      <div class="admin-list-actions">
        <button type="button" class="button-outline" data-editar="${escapar(m.id)}">Editar</button>
        <button type="button" class="button-outline" data-ativo="${escapar(m.id)}">${m.ativo ? "Arquivar" : "Ativar"}</button>
        <button type="button" class="button-danger" data-excluir="${escapar(m.id)}">Excluir</button>
      </div>
    </article>`;
  }).join("");
  $$("[data-editar]", raiz).forEach((b) => b.addEventListener("click", () => abrirEditor(b.dataset.editar)));
  $$("[data-ativo]", raiz).forEach((b) => b.addEventListener("click", async () => {
    const m = estado.modelos.find((x) => x.id === b.dataset.ativo);
    b.disabled = true;
    try {
      await slides.atualizarModelo(m.id, { ativo: !m.ativo, ...(m.ativo ? { padrao: false } : {}) });
      status(m.ativo ? `Modelo “${m.nome}” arquivado.` : `Modelo “${m.nome}” ativado.`);
      await carregarLista();
    } catch (e) { status(e.message, true); b.disabled = false; }
  }));
  $$("[data-excluir]", raiz).forEach((b) => b.addEventListener("click", async () => {
    const m = estado.modelos.find((x) => x.id === b.dataset.excluir);
    if (!m || !confirm(`Excluir o modelo “${m.nome}”? Os PowerPoints já baixados não são afetados.`)) return;
    b.disabled = true;
    try {
      await slides.excluirModelo(m.id);
      recordAdminActivity({ action: "delete", module: "modelos-slides", itemId: m.id, itemName: m.nome }).catch(() => {});
      if (estado.atual?.id === m.id) fecharEditor();
      status(`Modelo “${m.nome}” excluído.`);
      await carregarLista();
    } catch (e) { status(e.message, true); b.disabled = false; }
  }));
}

// ---------- editor ----------
function liberarImagens() {
  Object.values(estado.imagens).forEach((u) => u && URL.revokeObjectURL(u));
  estado.imagens = {};
}

async function carregarImagens(m) {
  liberarImagens();
  for (const tipo of ["fundo", "fundoTitulo", "logo"]) {
    if (m.arquivos[tipo]) estado.imagens[tipo] = await slides.imagemModelo(m.id, tipo).catch(() => null);
  }
}

function preencherFormulario() {
  const m = estado.atual, c = estado.rascunho;
  $("#ed-titulo").textContent = m.nome;
  $("#ed-nome").value = m.nome;
  $("#ed-fonte").value = c.fonte;
  $("#ed-cor").value = hexCor(c.cor);
  for (const k of ["tamanhoTitulo", "tamanhoLetra", "tamanhoMinimo", "linhasPorSlide", "logoLargura"]) $(`#ed-${k}`).value = c[k];
  $("#ed-alinhamento").value = c.alinhamento;
  $("#ed-negrito").checked = c.negrito === true;
  $("#ed-corAuto").checked = !c.corFinal;
  $("#ed-corFinal").value = hexCor(c.corFinal || m.corPredominante || "000000");
  $("#ed-corFinal").disabled = !c.corFinal;
  $("#ed-ativo").checked = m.ativo;
  $("#ed-padrao").checked = m.padrao;
  $("#ed-fontes").textContent = (m.arquivos.fontes || []).join(", ") || "nenhuma (o PowerPoint usa a fonte instalada no computador)";
  preencherCaixas();
}

function preencherCaixas() {
  for (const bloco of $$("[data-campos]")) {
    const caixa = estado.rascunho[bloco.dataset.campos];
    $$("input[data-k]", bloco).forEach((i) => { i.value = caixa[i.dataset.k]; });
  }
}

function desenharPrevias() {
  const c = estado.rascunho;
  if (!c) return;
  const fundoTitulo = estado.imagens.fundoTitulo || estado.imagens.fundo;
  for (const palco of $$(".slides-stage[data-caixa]")) {
    const chave = palco.dataset.caixa;
    const fundo = chave === "caixaTitulo" ? fundoTitulo : estado.imagens.fundo;
    palco.style.backgroundImage = fundo ? `url("${fundo}")` : "none";
    const box = $(".slides-box", palco), txt = $(".slides-text", palco);
    const p = caixaEmPercentual(c[chave]);
    Object.assign(box.style, { left: `${p.left}%`, top: `${p.top}%`, width: `${p.width}%`, height: `${p.height}%` });
    const largura = palco.getBoundingClientRect().width || 1;
    const tamanho = chave === "caixaTitulo" ? c.tamanhoTitulo : c.tamanhoLetra;
    const entre = chave === "caixaTitulo" ? c.entrelinhasTitulo : c.entrelinhasLetra;
    Object.assign(txt.style, {
      fontFamily: `"${c.fonte}", "Open Sans", Arial, sans-serif`,
      fontWeight: c.negrito ? "800" : "700",
      fontSize: `${pontosParaPixels(tamanho, largura)}px`,
      lineHeight: entre ? String(entre) : "1.36",
      color: hexCor(c.cor),
      textAlign: { esquerda: "left", centro: "center", direita: "right" }[c.alinhamento] || "center",
      justifyContent: { esquerda: "flex-start", centro: "center", direita: "flex-end" }[c.alinhamento] || "center"
    });
    txt.innerHTML = EXEMPLO[chave].map(escapar).join("<br>");
  }
  const final = $("#prev-final");
  final.style.backgroundColor = hexCor(c.corFinal || estado.atual?.corPredominante || "000000");
  const logo = $(".slides-logo", final);
  if (estado.imagens.logo) {
    logo.src = estado.imagens.logo;
    logo.style.width = `${(Math.min(c.logoLargura, 19) / 20) * 100}%`;
    logo.classList.remove("hidden");
  } else logo.classList.add("hidden");
}

async function abrirEditor(id, { manterAviso = false } = {}) {
  try {
    if (!manterAviso) status("Abrindo modelo…");
    const m = await slides.modelo(id);
    estado.atual = m;
    estado.rascunho = structuredClone(m.config);
    $("#slides-editor").classList.remove("hidden");
    preencherFormulario();
    await carregarImagens(m);
    desenharPrevias();
    if (!manterAviso) status("");
    status("", false, "#ed-status");
    $("#slides-editor").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) { status(e.message, true); }
}

function fecharEditor() {
  estado.atual = null;
  estado.rascunho = null;
  liberarImagens();
  $("#slides-editor").classList.add("hidden");
}

function lerFormulario() {
  const c = estado.rascunho;
  c.fonte = $("#ed-fonte").value.trim() || "Open Sans Bold";
  c.cor = $("#ed-cor").value.replace("#", "").toUpperCase();
  for (const k of ["tamanhoTitulo", "tamanhoLetra", "tamanhoMinimo", "linhasPorSlide"]) c[k] = Math.round(Number($(`#ed-${k}`).value) || c[k]);
  c.logoLargura = Number($("#ed-logoLargura").value) || c.logoLargura;
  c.alinhamento = $("#ed-alinhamento").value;
  c.negrito = $("#ed-negrito").checked;
  c.corFinal = $("#ed-corAuto").checked ? null : $("#ed-corFinal").value.replace("#", "").toUpperCase();
  $("#ed-corFinal").disabled = $("#ed-corAuto").checked;
  for (const bloco of $$("[data-campos]")) {
    const nova = {};
    $$("input[data-k]", bloco).forEach((i) => { nova[i.dataset.k] = Number(i.value); });
    c[bloco.dataset.campos] = limitarCaixa(nova);
  }
}

/** Arrastar a caixa (mover) ou o canto (redimensionar) sobre a prévia. */
function ativarArraste(palco) {
  const box = $(".slides-box", palco);
  let inicio = null;
  box.addEventListener("pointerdown", (ev) => {
    if (!estado.rascunho) return;
    ev.preventDefault();
    box.setPointerCapture(ev.pointerId);
    inicio = { x: ev.clientX, y: ev.clientY, caixa: { ...estado.rascunho[palco.dataset.caixa] }, modo: ev.target.classList.contains("slides-handle") ? "redimensionar" : "mover" };
    box.classList.add("is-dragging");
  });
  box.addEventListener("pointermove", (ev) => {
    if (!inicio) return;
    const largura = palco.getBoundingClientRect().width;
    estado.rascunho[palco.dataset.caixa] = ajustarCaixa(inicio.caixa, { dxPx: ev.clientX - inicio.x, dyPx: ev.clientY - inicio.y, larguraPx: largura, modo: inicio.modo });
    preencherCaixas();
    desenharPrevias();
  });
  const soltar = () => { inicio = null; box.classList.remove("is-dragging"); };
  box.addEventListener("pointerup", soltar);
  box.addEventListener("pointercancel", soltar);
}

async function salvar(ev) {
  ev.preventDefault();
  if (!estado.atual) return;
  lerFormulario();
  const botao = $('#ed-form button[type="submit"]');
  botao.disabled = true;
  status("Salvando…", false, "#ed-status");
  try {
    const m = await slides.atualizarModelo(estado.atual.id, {
      nome: $("#ed-nome").value, config: estado.rascunho, ativo: $("#ed-ativo").checked, padrao: $("#ed-padrao").checked
    });
    recordAdminActivity({ action: "update", module: "modelos-slides", itemId: m.id, itemName: m.nome }).catch(() => {});
    estado.atual = m;
    estado.rascunho = structuredClone(m.config);
    preencherFormulario();
    desenharPrevias();
    status("Modelo salvo. Os próximos PowerPoints já saem com estas configurações.", false, "#ed-status");
    await carregarLista();
  } catch (e) {
    status(e.message, true, "#ed-status");
  } finally { botao.disabled = false; }
}

async function enviarImagem(input) {
  const arquivo = input.files?.[0];
  if (!arquivo || !estado.atual) return;
  status("Enviando imagem…", false, "#ed-status");
  try {
    const m = await slides.enviarImagem(estado.atual.id, input.dataset.imagem, arquivo);
    estado.atual = { ...m };
    await carregarImagens(m);
    if (input.dataset.imagem === "fundo" && !estado.rascunho.corFinal) preencherFormulario();
    desenharPrevias();
    status("Imagem enviada.", false, "#ed-status");
    await carregarLista();
  } catch (e) {
    status(e.message, true, "#ed-status");
  } finally { input.value = ""; }
}

async function removerImagem(tipo) {
  if (!estado.atual) return;
  try {
    const m = await slides.atualizarModelo(estado.atual.id, { removerArquivo: tipo });
    estado.atual = m;
    await carregarImagens(m);
    desenharPrevias();
    status(tipo === "logo" ? "Logo removida." : "O título agora usa o mesmo fundo da letra.", false, "#ed-status");
    await carregarLista();
  } catch (e) { status(e.message, true, "#ed-status"); }
}

// ---------- criar / importar ----------
async function importar(ev) {
  ev.preventDefault();
  const arquivo = $("#importar-arquivo").files?.[0];
  const nome = $("#importar-nome").value.trim();
  if (!arquivo) return;
  const botao = $('#slides-importar button[type="submit"]');
  botao.disabled = true;
  status("Lendo o PowerPoint… (arquivos com vídeo podem demorar)");
  try {
    const r = await slides.importarPptx(arquivo, nome);
    recordAdminActivity({ action: "create", module: "modelos-slides", itemId: r.modelo.id, itemName: r.modelo.nome, details: "importado de .pptx" }).catch(() => {});
    const lidos = [r.importado.fundo ? "fundo" : "", r.importado.fundoTitulo ? "fundo do título" : "", r.importado.logoRecortada ? "logo recortada do fundo" : "", r.importado.fontes.length ? `fonte ${r.importado.fontes.join(", ")}` : ""].filter(Boolean);
    status(`Modelo “${r.modelo.nome}” criado. Lido do arquivo: ${lidos.join(", ") || "só as posições do texto"}. Confira a prévia abaixo.`);
    ev.target.reset();
    await carregarLista();
    await abrirEditor(r.modelo.id, { manterAviso: true });
  } catch (e) {
    status(e.message, true);
  } finally { botao.disabled = false; }
}

async function criar(ev) {
  ev.preventDefault();
  try {
    const m = await slides.criarModelo({ nome: $("#novo-nome").value });
    recordAdminActivity({ action: "create", module: "modelos-slides", itemId: m.id, itemName: m.nome }).catch(() => {});
    ev.target.reset();
    status(`Modelo “${m.nome}” criado. Envie o fundo e ajuste a caixa da letra.`);
    await carregarLista();
    await abrirEditor(m.id, { manterAviso: true });
  } catch (e) { status(e.message, true); }
}

document.addEventListener("DOMContentLoaded", () => {
  $("#slides-importar").addEventListener("submit", importar);
  $("#slides-novo").addEventListener("submit", criar);
  $("#ed-form").addEventListener("submit", salvar);
  $("#ed-fechar").addEventListener("click", fecharEditor);
  $("#ed-desfazer").addEventListener("click", () => {
    if (!estado.atual) return;
    estado.rascunho = structuredClone(estado.atual.config);
    preencherFormulario();
    desenharPrevias();
  });
  $("#ed-form").addEventListener("input", (ev) => {
    if (ev.target.type === "file" || ev.target.id === "ed-nome") return;
    lerFormulario();
    desenharPrevias();
  });
  $$("input[data-imagem]").forEach((i) => i.addEventListener("change", () => enviarImagem(i)));
  $$("[data-remover]").forEach((b) => b.addEventListener("click", () => removerImagem(b.dataset.remover)));
  $$(".slides-stage[data-caixa]").forEach(ativarArraste);
  new ResizeObserver(() => desenharPrevias()).observe($(".slides-previews"));

  observarLogin(async (user) => {
    if (!user || estado.carregado) return;
    estado.carregado = true;
    try {
      const eu = await slides.eu();
      if (!eu.admin) { status("Só um ADM pode gerenciar os modelos de slides.", true); return; }
      await carregarLista();
    } catch (e) {
      estado.carregado = false;
      status(e.message, true);
    }
  });
});
