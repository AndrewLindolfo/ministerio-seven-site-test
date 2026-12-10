import {
  cloneDefaultMemberPermissions,
  getEffectiveMemberPermissions,
  listMembers,
  removeMember,
  saveMember
} from "../services/member-permissions-service.js";
import { watchAuth } from "../auth.js";
import { recordAdminActivity } from "../services/admin-activity-service.js";
import { takeCadastroPrefill } from "../lib/cadastro-prefill.js";
import { slides } from "../services/slides-service.js";

// Cadastro de integrantes do ambiente de teste. Segue o mesmo modelo de dados
// do site oficial (coleção "integrantes", documento email_<e-mail>), sem a
// parte de permissões da galeria, que no oficial vive no servidor da galeria.

const $ = (selector) => document.querySelector(selector);
let members = [];
let pendingPrefill = takeCadastroPrefill("integrante");
// permissão do gerador de PowerPoint: fica no servidor da galeria (por e-mail), não no Firestore.
// undefined = carregando, null = servidor fora do ar, Map = e-mail → pode usar
let geradorPorEmail;
const AVISO_GERADOR = "ADMs sempre podem usar. Para o integrante, o card aparece em Ferramentas depois que ele entrar no site com esta conta.";
const emailNormal = (v) => String(v || "").trim().toLowerCase();

function writeGerador(email = "") {
  const input = $("#member-gerador");
  input.checked = geradorPorEmail instanceof Map && geradorPorEmail.get(emailNormal(email)) === true;
  input.disabled = !(geradorPorEmail instanceof Map);
  $("#member-gerador-aviso").textContent = geradorPorEmail === undefined
    ? "Carregando permissão do gerador…"
    : geradorPorEmail === null
      ? "Não foi possível falar com o servidor do gerador agora. Esta permissão não pode ser alterada neste momento; o resto do cadastro funciona normalmente."
      : AVISO_GERADOR;
}

async function loadGerador() {
  try {
    const lista = await slides.permissoes();
    geradorPorEmail = new Map(lista.map((p) => [p.email, p.gerador === true]));
  } catch {
    geradorPorEmail = null;
  }
  writeGerador($("#member-email").value);
}

async function saveGerador(email) {
  if (!(geradorPorEmail instanceof Map)) return "";
  const chave = emailNormal(email);
  const quer = $("#member-gerador").checked;
  if ((geradorPorEmail.get(chave) === true) === quer) return "";
  try {
    const salvo = await slides.salvarPermissao(chave, quer);
    geradorPorEmail.set(salvo.email, salvo.gerador === true);
    return "";
  } catch (error) {
    return ` Atenção: a permissão do gerador não foi salva (${error?.message || "servidor indisponível"}).`;
  }
}

function escapeHtml(value = "") {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
}

function setStatus(message = "", error = false) {
  $("#member-status").textContent = message;
  $("#member-status").classList.toggle("error", error);
}

function readPermissions() {
  const permissions = cloneDefaultMemberPermissions();
  document.querySelectorAll("[data-member-permission]").forEach((input) => {
    const [moduleKey, permissionKey] = input.dataset.memberPermission.split(".");
    if (permissions[moduleKey] && permissionKey in permissions[moduleKey]) {
      permissions[moduleKey][permissionKey] = input.checked === true;
    }
  });
  return permissions;
}

function writePermissions(member = null) {
  const permissions = getEffectiveMemberPermissions(member);
  document.querySelectorAll("[data-member-permission]").forEach((input) => {
    const [moduleKey, permissionKey] = input.dataset.memberPermission.split(".");
    input.checked = permissions?.[moduleKey]?.[permissionKey] === true;
  });
}

function resetForm() {
  $("#member-id").value = "";
  $("#member-name").value = "";
  $("#member-email").value = "";
  $("#member-active").checked = true;
  $("#member-uid-status").textContent = "No primeiro login com e-mail confirmado, a conta será vinculada automaticamente a este integrante.";
  writePermissions();
  writeGerador("");
}

function loadMember(member) {
  $("#member-id").value = member.id;
  $("#member-name").value = member.name || "";
  $("#member-email").value = member.email || "";
  $("#member-active").checked = member.active === true;
  $("#member-uid-status").textContent = member.uid ? "Esta conta já está vinculada ao integrante." : "Aguardando o primeiro login desta conta.";
  writePermissions(member);
  writeGerador(member.email);
}

function applyPrefill() {
  const prefill = pendingPrefill;
  if (!prefill?.email) return;
  pendingPrefill = null;
  const existing = members.find((item) => String(item.email || "").toLowerCase() === prefill.email);
  if (existing) {
    loadMember(existing);
    $("#member-prefill-text").textContent = "Esta pessoa já é integrante. Os dados dela foram abertos para edição.";
  } else {
    resetForm();
    $("#member-name").value = prefill.name || "";
    $("#member-email").value = prefill.email;
    $("#member-prefill-text").textContent = "Nome e e-mail já foram preenchidos.";
  }
  $("#member-prefill-note").classList.remove("hidden");
  $("#member-name").focus();
}

function permissionTags(member) {
  const permissions = getEffectiveMemberPermissions(member);
  const tags = Object.entries(permissions.ensaios)
    .filter(([, enabled]) => enabled)
    .map(([key]) => ({ create: "Criar ensaio", edit: "Editar ensaio", delete: "Excluir ensaio" }[key]));
  if (permissions.tutoriais.view) tags.push("Ver tutoriais");
  if (geradorPorEmail instanceof Map && geradorPorEmail.get(emailNormal(member.email)) === true) tags.push("Gerador de PowerPoint");
  return tags;
}

function renderList() {
  const root = $("#member-list");
  root.innerHTML = members.length ? members.map((member) => `
    <article class="admin-list-card">
      <div>
        <strong>${escapeHtml(member.name)}</strong>
        <p class="admin-admin-email">${escapeHtml(member.email)}</p>
        <p class="admin-admin-email">${member.active ? "Ativo" : "Inativo"} • ${member.uid ? "Conta vinculada" : "Aguardando primeiro login"}</p>
        <div class="admin-admin-tags">${permissionTags(member).map((tag) => `<span class="admin-admin-tag">${tag}</span>`).join("") || '<span class="admin-admin-tag">Somente visualização</span>'}</div>
      </div>
      <div class="admin-list-actions"><button type="button" class="button-outline" data-edit-member="${escapeHtml(member.id)}">Editar</button><button type="button" class="button-danger" data-delete-member="${escapeHtml(member.id)}">Excluir</button></div>
    </article>`).join("") : "<p>Nenhum integrante cadastrado.</p>";
  setStatus(members.length ? `${members.length} integrante(s) cadastrado(s).` : "");
  root.querySelectorAll("[data-edit-member]").forEach((button) => button.addEventListener("click", () => {
    const member = members.find((item) => item.id === button.dataset.editMember);
    if (!member) return;
    loadMember(member);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }));
  root.querySelectorAll("[data-delete-member]").forEach((button) => button.addEventListener("click", async () => {
    const member = members.find((item) => item.id === button.dataset.deleteMember);
    if (!member || !confirm(`Excluir o integrante “${member.name}”?`)) return;
    button.disabled = true;
    try {
      await removeMember(member.id);
      // tira também a permissão do gerador (se o servidor estiver no ar)
      if (geradorPorEmail instanceof Map && geradorPorEmail.get(emailNormal(member.email))) {
        await slides.salvarPermissao(emailNormal(member.email), false).then(() => geradorPorEmail.set(emailNormal(member.email), false)).catch(() => {});
      }
      recordAdminActivity({ action: "delete", module: "integrantes", itemId: member.id, itemName: member.name || member.email }).catch(() => {});
      members = members.filter((item) => item.id !== member.id);
      renderList();
    } catch (error) {
      setStatus(error?.message || "Não foi possível excluir o integrante.", true);
      button.disabled = false;
    }
  }));
}

document.addEventListener("DOMContentLoaded", () => {
  resetForm();
  if (pendingPrefill) {
    $("#member-name").value = pendingPrefill.name || "";
    $("#member-email").value = pendingPrefill.email || "";
  }
  $("#member-reset").addEventListener("click", resetForm);
  $("#member-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = { name: $("#member-name").value, email: $("#member-email").value, active: $("#member-active").checked, permissions: readPermissions() };
    const existingId = $("#member-id").value;
    form.querySelectorAll("input, button").forEach((control) => { control.disabled = true; });
    setStatus("Salvando integrante…");
    try {
      const savedId = await saveMember(payload, existingId);
      const avisoGerador = await saveGerador(payload.email);
      recordAdminActivity({ action: existingId ? "update" : "create", module: "integrantes", itemId: savedId, itemName: payload.name, details: payload.email }).catch(() => {});
      resetForm();
      members = await listMembers();
      renderList();
      setStatus(`Integrante salvo com sucesso.${avisoGerador}`, !!avisoGerador);
    } catch (error) {
      setStatus(error?.message || "Não foi possível salvar o integrante.", true);
    } finally {
      form.querySelectorAll("input, button").forEach((control) => { control.disabled = false; });
    }
  });
});

let loaded = false;
watchAuth(async (user) => {
  if (!user || loaded) return;
  try {
    setStatus("Carregando integrantes…");
    members = await listMembers();
    renderList();
    applyPrefill();
    loaded = true;
    await loadGerador();
    renderList();
  } catch (error) {
    setStatus(error?.message || "Não foi possível carregar os integrantes.", true);
  }
});
