// Card "Gerador de PowerPoint" em Ferramentas: só aparece para ADM ou integrante com a permissão do gerador.
import { slides, observarLogin } from "../services/slides-service.js";
import { filtrarMusicas, porcentagem } from "../lib/slides-tools.js";

const $ = (s) => document.querySelector(s);
const estado = { musicas: [], marcadas: new Set(), modelos: [], carregado: false, gerando: false };

function escapar(v = "") {
  return String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function mostrarCard(sim) {
  const card = $("#tool-card-gerador");
  if (!card) return;
  card.classList.toggle("hidden", !sim);
  card.setAttribute("aria-hidden", sim ? "false" : "true");
}

function visiveis() {
  return filtrarMusicas(estado.musicas, $("#gerador-busca").value);
}

function atualizarContagem() {
  const n = estado.marcadas.size;
  $("#gerador-contagem").textContent = n ? `${n} música${n > 1 ? "s" : ""} marcada${n > 1 ? "s" : ""}` : "Nenhuma música marcada";
  $("#gerador-gerar").disabled = !n || estado.gerando || !estado.modelos.length;
  $("#gerador-gerar").textContent = n > 1 ? `Gerar PowerPoint (${n} músicas, .zip)` : "Gerar PowerPoint";
}

function desenharLista() {
  const lista = visiveis();
  const raiz = $("#gerador-lista");
  if (!estado.musicas.length) { raiz.innerHTML = '<p class="gerador-vazio">Nenhuma música ativa no site.</p>'; return; }
  raiz.innerHTML = lista.length ? lista.map((m) => `
    <label class="gerador-item">
      <input type="checkbox" value="${escapar(m.id)}" ${estado.marcadas.has(m.id) ? "checked" : ""} />
      <span>${escapar(m.titulo)}${m.subtitulo ? `<small>${escapar(m.subtitulo)}</small>` : ""}</span>
    </label>`).join("") : '<p class="gerador-vazio">Nenhuma música encontrada com essa busca.</p>';
  raiz.querySelectorAll("input[type=checkbox]").forEach((c) => c.addEventListener("change", () => {
    if (c.checked) estado.marcadas.add(c.value); else estado.marcadas.delete(c.value);
    atualizarContagem();
  }));
  atualizarContagem();
}

function desenharModelos() {
  const sel = $("#gerador-modelo");
  sel.innerHTML = estado.modelos.length
    ? estado.modelos.map((m) => `<option value="${escapar(m.id)}" ${m.padrao ? "selected" : ""}>${escapar(m.nome)}${m.padrao ? " (padrão)" : ""}</option>`).join("")
    : '<option value="">Nenhum modelo cadastrado — peça a um ADM</option>';
  sel.disabled = !estado.modelos.length;
}

function progresso(feitas, total, texto) {
  $("#gerador-progresso").classList.remove("hidden");
  $("#gerador-barra").style.width = `${porcentagem(feitas, total)}%`;
  $("#gerador-status").textContent = texto;
}

function baixar(url) {
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function gerar() {
  if (estado.gerando || !estado.marcadas.size) return;
  estado.gerando = true;
  atualizarContagem();
  $("#gerador-falhas").innerHTML = "";
  // mantém a ordem da lista (alfabética), não a ordem dos cliques
  const ids = estado.musicas.filter((m) => estado.marcadas.has(m.id)).map((m) => m.id);
  progresso(0, ids.length, "Preparando…");
  try {
    let t = await slides.gerar(ids, $("#gerador-modelo").value || undefined);
    while (t.status === "gerando") {
      progresso(t.feitas, t.total, t.atual ? `Gerando ${t.feitas + 1} de ${t.total}: ${t.atual}` : `Gerando ${t.feitas} de ${t.total}…`);
      await esperar(600);
      t = await slides.tarefa(t.id);
    }
    if (t.falhas?.length) {
      const nomes = new Map(estado.musicas.map((m) => [m.id, m.titulo]));
      $("#gerador-falhas").innerHTML = t.falhas.map((f) => `<li>${escapar(nomes.get(f.id) || f.id)}: ${escapar(f.erro)}</li>`).join("");
    }
    if (t.status !== "pronto") throw new Error(t.erro || "Não foi possível gerar os slides.");
    progresso(t.total, t.total, `Pronto! Baixando ${t.nome}…`);
    baixar(slides.urlDownload(t.url));
    setTimeout(() => { if (!estado.gerando) $("#gerador-status").textContent = `Pronto: ${t.nome}. Se o download não começou, gere de novo.`; }, 1500);
  } catch (e) {
    progresso(0, 1, e?.message || "Não foi possível gerar os slides.");
  } finally {
    estado.gerando = false;
    atualizarContagem();
  }
}

async function carregar() {
  if (estado.carregado) return;
  estado.carregado = true;
  $("#gerador-lista").innerHTML = '<p class="gerador-vazio">Carregando músicas…</p>';
  try {
    const [musicas, modelos] = await Promise.all([slides.musicas(), slides.modelos()]);
    estado.musicas = musicas;
    estado.modelos = modelos;
    desenharModelos();
    desenharLista();
  } catch (e) {
    estado.carregado = false;
    $("#gerador-lista").innerHTML = `<p class="gerador-vazio">${escapar(e?.message || "Não foi possível carregar as músicas.")}</p>`;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  if (!$("#tool-card-gerador")) return;
  $("#gerador-busca").addEventListener("input", desenharLista);
  $("#gerador-marcar").addEventListener("click", () => { visiveis().forEach((m) => estado.marcadas.add(m.id)); desenharLista(); });
  $("#gerador-desmarcar").addEventListener("click", () => { visiveis().forEach((m) => estado.marcadas.delete(m.id)); desenharLista(); });
  $("#gerador-gerar").addEventListener("click", gerar);
  // carrega a lista só quando a pessoa abre o card
  document.querySelectorAll('.tool-expand-btn[data-target="gerador"], .tool-focus-btn[data-target="gerador"], .tool-fullscreen-btn[data-target="gerador"]')
    .forEach((b) => b.addEventListener("click", carregar));

  observarLogin(async (user) => {
    if (!user) { mostrarCard(false); return; }
    try {
      const eu = await slides.eu();
      mostrarCard(eu.podeUsar === true);
    } catch {
      mostrarCard(false); // servidor fora do ar: o card simplesmente não aparece
    }
  });
});
