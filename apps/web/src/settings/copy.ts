// Author(s): Sophia Koshy
// Start date: 2026-12-02
// Last updated: 2026-12-08
// P5: MVP
// Purpose: the text of the admin settings page, in English and Spanish

import type { Role, UserStatus } from "./api";

export type Language = "en" | "es";

export const LANGUAGES: Language[] = ["en", "es"];
export const DEFAULT_LANGUAGE: Language = "en";

export interface Copy {
  title: string;
  subtitle: string;
  inviteButton: string;
  language: { label: string; en: string; es: string };
  table: {
    name: string;
    email: string;
    role: string;
    status: string;
    actions: string;
    pending: string;
    empty: string;
    loading: string;
    roleFor: (who: string) => string;
  };
  roles: Record<Role, string>;
  statuses: Record<UserStatus, string>;
  yourSettings: string;
  accountManagement: string;
  theme: { 
    label: string; 
    system: string; 
    light: string; 
    dark: string 
  },
  userSettings: { 
    title: string; 
    subtitle: string; 
    loading: string; 
    email: string; 
    password: string; 
    resetPasswordButton: string 
  };
  actions: {
    resetPassword: string;
    remove: string;
    editFor: (who: string) => string;
    removeFor: (who: string) => string;
  };
  removeDialog: {
    title: string;
    body: (who: string) => string;
    confirm: string;
    cancel: string;
  };
  notices: {
    roleChanged: (who: string, role: string) => string;
    removed: (who: string) => string;
  };
  errors: {
    unauthorized: string;
    forbidden: string;
    notFound: string;
    cannotModifySelf: string;
    network: string;
    generic: string;
    retry: string;
  };
}

const en: Copy = {
  title: "Admin settings",
  subtitle: "Changes apply to every crew member in the agency.",
  inviteButton: "Invite new user",
  language: { label: "Language", en: "English", es: "Español" },
  table: {
    name: "Name",
    email: "Email",
    role: "Role",
    status: "Status",
    actions: "Actions",
    pending: "Not set up yet",
    empty: "There are no users yet.",
    loading: "Loading users…",
    roleFor: (who) => `Role for ${who}`,
  },
  roles: {
    trainee: "Trainee",
    provider: "User",
    admin: "Admin",
    board: "Board",
  },
  statuses: {
    active: "Active",
    invited: "Invited",
    terminated: "Terminated",
  },
  yourSettings: "Your settings",
  accountManagement: "Account management",
  theme: { 
    label: "Theme", 
    system: "Auto", 
    light: "Light", 
    dark: "Dark" 
  },
  userSettings: { 
    title: "My settings", 
    subtitle: "Manage your personal information and preferences", 
    loading: "Loading your settings…", 
    email: "Email", 
    password: "Password", 
    resetPasswordButton: "Reset password" 
  },
  actions: {
    resetPassword: "Reset password",
    remove: "Remove",
    editFor: (who) => `Edit password for ${who}`,
    removeFor: (who) => `Remove ${who}`,
  },
  removeDialog: {
    title: "Remove this account?",
    body: (who) =>
      `${who} will no longer be able to sign in. Their records are kept, and their status will show as terminated.`,
    confirm: "Remove account",
    cancel: "Cancel",
  },
  notices: {
    roleChanged: (who, role) => `${who} is now ${role}.`,
    removed: (who) => `${who} was removed.`,
  },
  errors: {
    unauthorized: "Please sign in to continue.",
    forbidden: "Only admins can do this.",
    notFound: "That user no longer exists. The list will refresh.",
    cannotModifySelf: "You cannot change or remove your own account.",
    network: "Could not reach the server. Check your connection and try again.",
    generic: "Something went wrong. Please try again.",
    retry: "Retry",
  },
};

const es: Copy = {
  title: "Configuración de administrador",
  subtitle: "Administre quién puede iniciar sesión y qué puede hacer",
  inviteButton: "Invitar a un usuario",
  language: { label: "Idioma", en: "English", es: "Español" },
  table: {
    name: "Nombre",
    email: "Correo electrónico",
    role: "Rol",
    status: "Estado",
    actions: "Acciones",
    pending: "Aún sin configurar",
    empty: "Todavía no hay usuarios.",
    loading: "Cargando usuarios…",
    roleFor: (who) => `Rol de ${who}`,
  },
  roles: {
    trainee: "Aprendiz",
    provider: "Usuario",
    admin: "Administrador",
    board: "Junta",
  },
  statuses: {
    active: "Activo",
    invited: "Invitado",
    terminated: "Dado de baja",
  },
  yourSettings: "Tus configuraciones",
  accountManagement: "Administración de cuentas",
  theme: { label: "Tema", system: "Auto", light: "Claro", dark: "Oscuro" },
  actions: {
    resetPassword: "Restablecer contraseña",
    remove: "Eliminar",
    editFor: (who) => `Editar la contraseña de ${who}`,
    removeFor: (who) => `Eliminar a ${who}`,
  },
  userSettings: { 
    title: "Mis Ajustes", 
    subtitle: "Gestiona tu información personal y tus preferencias", 
    loading: "Cargando tu configuración…", 
    email: "correo electrónico", 
    password: "Contraseña", 
    resetPasswordButton: "Restablecer Contraseña" 
  },
  removeDialog: {
    title: "¿Eliminar esta cuenta?",
    body: (who) =>
      `${who} ya no podrá iniciar sesión. Sus registros se conservan y su estado aparecerá como dado de baja.`,
    confirm: "Eliminar cuenta",
    cancel: "Cancelar",
  },
  notices: {
    roleChanged: (who, role) => `${who} ahora tiene el rol: ${role}.`,
    removed: (who) => `Se eliminó a ${who}.`,
  },
  errors: {
    unauthorized: "Inicie sesión para continuar.",
    forbidden: "Solo los administradores pueden hacer esto.",
    notFound: "Ese usuario ya no existe. La lista se actualizará.",
    cannotModifySelf: "No puede cambiar ni eliminar su propia cuenta.",
    network: "No se pudo conectar con el servidor. Revise su conexión e inténtelo de nuevo.",
    generic: "Ocurrió un problema. Inténtelo de nuevo.",
    retry: "Reintentar",
  },
};

export const copy: Record<Language, Copy> = { en, es };
