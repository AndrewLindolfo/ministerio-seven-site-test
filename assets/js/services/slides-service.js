// Cliente da API do gerador de PowerPoint (servidor da galeria, rotas /slides).
// O servidor confere o login pelo token do Firebase deste site e lê o papel (ADM / integrante) no Firestore deste projeto.
import { auth } from "../firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { SITE_CONFIG } from "../config.js";
import { resolverApiBase } from "../lib/slides-tools.js";

const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
export const SLIDES_API = resolverApiBase(SITE_CONFIG.slides?.apiBase, { hostname: location.hostname, storage: localStorage });

async function token() {
  // só em teste local com o servidor-dev: localStorage.slidesTokenTeste = "dev-teste-admin"
  if (LOCAL && localStorage.getItem("slidesTokenTeste")) return localStorage.getItem("slidesTokenTeste");
  await auth.authStateReady?.();
  return auth.currentUser ? auth.currentUser.getIdToken() : null;
}

export function observarLogin(callback) {
  if (LOCAL && localStorage.getItem("slidesTokenTeste")) { callback({ uid: "teste-local" }); return () => {}; }
  return onAuthStateChanged(auth, callback);
}

export class ErroSlides extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}

async function chamar(caminho, { metodo = "GET", corpo, arquivo, tipo, resposta = "json" } = {}) {
  if (!SLIDES_API) throw new ErroSlides(0, "O gerador de slides não está configurado neste site.");
  const tk = await token();
  const headers = {};
  if (tk) headers.Authorization = `Bearer ${tk}`;
  let body;
  if (arquivo) { body = arquivo; headers["Content-Type"] = tipo || arquivo.type || "application/octet-stream"; }
  else if (corpo !== undefined) { body = JSON.stringify(corpo); headers["Content-Type"] = "application/json"; }
  let r;
  try {
    r = await fetch(SLIDES_API + caminho, { method: metodo, headers, body });
  } catch {
    throw new ErroSlides(0, "Não foi possível falar com o servidor do gerador agora. Tente de novo em instantes.");
  }
  if (!r.ok) {
    let msg = "Erro no gerador de slides.";
    try { msg = (await r.json()).erro || msg; } catch { /* sem corpo */ }
    throw new ErroSlides(r.status, msg);
  }
  return resposta === "blob" ? r.blob() : r.json();
}

const enc = encodeURIComponent;

export const slides = {
  eu: () => chamar("/slides/eu"),
  musicas: async () => (await chamar("/slides/musicas")).musicas,
  modelos: async (todos = false) => (await chamar(`/slides/modelos${todos ? "?todos=1" : ""}`)).modelos,
  modelo: async (id) => (await chamar(`/slides/modelos/${enc(id)}`)).modelo,
  criarModelo: async (dados) => (await chamar("/slides/modelos", { metodo: "POST", corpo: dados })).modelo,
  atualizarModelo: async (id, dados) => (await chamar(`/slides/modelos/${enc(id)}`, { metodo: "PUT", corpo: dados })).modelo,
  excluirModelo: (id) => chamar(`/slides/modelos/${enc(id)}`, { metodo: "DELETE" }),
  importarPptx: (arquivo, nome) => chamar(`/slides/modelos/importar?nome=${enc(nome || "")}`, {
    metodo: "POST", arquivo, tipo: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  }),
  enviarImagem: async (id, tipoArquivo, arquivo) => (await chamar(`/slides/modelos/${enc(id)}/arquivos/${enc(tipoArquivo)}`, { metodo: "PUT", arquivo })).modelo,
  /** Imagem do modelo (fundo, fundoTitulo, logo) como URL local para a prévia. */
  imagemModelo: async (id, tipoArquivo) => URL.createObjectURL(await chamar(`/slides/modelos/${enc(id)}/arquivos/${enc(tipoArquivo)}`, { resposta: "blob" })),
  gerar: async (musicas, modelo) => (await chamar("/slides/gerar", { metodo: "POST", corpo: { musicas, ...(modelo ? { modelo } : {}) } })).tarefa,
  tarefa: async (id) => (await chamar(`/slides/tarefas/${enc(id)}`)).tarefa,
  urlDownload: (caminho) => SLIDES_API + caminho,
  permissoes: async () => (await chamar("/slides/permissoes")).permissoes,
  salvarPermissao: async (email, gerador) => (await chamar(`/slides/permissoes/${enc(email)}`, { metodo: "PUT", corpo: { gerador } })).permissoes
};
