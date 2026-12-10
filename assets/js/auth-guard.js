import { logout, watchAuth, validateAdminUser } from "./auth.js";
import { canAccessAdminPage } from "./services/admin-permissions-service.js";
import { getAdminSiteUrl, getPublicSiteUrl } from "./config.js";
import { isUserBlocked, syncUserRecord } from "./services/public-user-service.js";

function resolveAdminPageKey() {
  const path = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  if (path.endsWith("/admin/index.html")) return "dashboard";
  if (path.endsWith("/admin/admins.html")) return "admins";
  if (path.endsWith("/admin/integrantes.html")) return "integrantes";
  if (path.endsWith("/admin/pessoas.html")) return "pessoas";
  if (path.endsWith("/admin/modelos-slides.html")) return "modelos-slides";
  if (path.endsWith("/admin/musicas.html")) return "musicas";
  if (path.endsWith("/admin/editor-musica.html")) return params.get("id") ? "editor-musica-edit" : "editor-musica-create";
  if (path.endsWith("/admin/cifras.html")) return "cifras";
  if (path.endsWith("/admin/editor-cifra.html")) return params.get("id") ? "editor-cifra-edit" : "editor-cifra-create";
  if (path.endsWith("/admin/programacoes.html")) return "programacoes";
  if (path.endsWith("/admin/ensaios.html")) return "ensaios";
  if (path.endsWith("/admin/editor-ensaio.html")) return params.get("id") ? "editor-ensaio-edit" : "editor-ensaio-create";
  if (path.endsWith("/admin/fotos.html")) return "fotos";
  if (path.endsWith("/admin/downloads.html")) return "downloads";
  if (path.endsWith("/admin/downloads-geral.html")) return "downloads-geral";
  if (path.endsWith("/admin/downloads-por-musica.html")) return "downloads-por-musica";
  if (path.endsWith("/admin/contatos.html")) return "contatos";
  if (path.endsWith("/admin/notificacoes.html")) return "notificacoes";
  if (path.endsWith("/admin/links.html")) return "links";
  if (path.endsWith("/admin/backup.html")) return "backup";
  if (path.endsWith("/admin/logs.html")) return "logs";
  return "dashboard";
}

export function protectAdminPage() {
  watchAuth(async (user) => {
    if (!user) {
      window.location.href = getPublicSiteUrl("login.html");
      return;
    }

    try {
      const validation = await validateAdminUser(user);
      if (!validation.ok) {
        if (validation.reason === "uid-mismatch") {
          alert("Este acesso administrativo está vinculado a outro UID. Faça login com a conta Google correta.");
        } else {
          alert("Seu e-mail não está autorizado para acessar a área administrativa.");
        }
        await logout();
        return;
      }

      if (await isUserBlocked(user.uid)) {
        alert("Seu acesso ao site foi bloqueado.");
        await logout();
        return;
      }
      syncUserRecord(user).catch(() => {});

      const pageKey = resolveAdminPageKey();
      if (!canAccessAdminPage(validation.admin, pageKey)) {
        alert("Você não tem permissão para acessar esta página.");
        window.location.href = getAdminSiteUrl("index.html");
      }
    } catch (error) {
      console.error("Erro ao validar acesso administrativo:", error);
      alert("Não foi possível validar o acesso administrativo.");
      window.location.href = getPublicSiteUrl("login.html");
    }
  });
}

protectAdminPage();
