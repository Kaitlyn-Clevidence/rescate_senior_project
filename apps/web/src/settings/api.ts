// Author(s): Sophia Koshy
// Start date: 2026-12-02
// Last updated: 2026-12-02
// P5: MVP
// Purpose: the settings page's connection to the API 

export type Role = "trainee" | "provider" | "admin" | "board";

export const ROLES: Role[] = ["trainee", "provider", "admin", "board"];

export type UserStatus = "active" | "invited" | "terminated";

export interface AdminUser {
  user_id: number;
  name: string | null;
  email: string;
  role: Role;
  status: UserStatus;
}

export interface UserSettings { 
  email: string; 
  name: string | null; 
  role: Role; 
  language: "en" | "es" 
}

export const ACCOUNT_BASE = "/api/account";

// change the request signature and its fetch line:
export async function getMySettings(signal?: AbortSignal): Promise<UserSettings> {
  const body = (await request("/settings", { signal }, ACCOUNT_BASE)) as { settings: UserSettings };
  return body.settings;
}

export type ApiErrorCode =
  | "unauthorized" // not logged in 
  | "forbidden" // logged in but not an admin 
  | "not_found" // that user no longer exists 
  | "cannot_modify_self" // an admin tried to change or remove themselves
  | "network" // the server could not be reached
  | "server"; // anything else

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status?: number;

  constructor(code: ApiErrorCode, message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

const KNOWN_CODES: ApiErrorCode[] = ["unauthorized", "forbidden", "not_found", "cannot_modify_self"];

export const API_BASE = "/api/admin";

function authHeaders(): Record<string, string> {
  const demoUser = import.meta.env.VITE_DEMO_USER_ID as string | undefined;
  return demoUser ? { "X-Demo-User": demoUser } : {};
}

async function request(path: string, init: RequestInit = {}, base = API_BASE): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...init,
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...authHeaders(),
      },
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err; // the caller cancelled; not a failure
    throw new ApiError("network", "Network error");
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
    // the route guard answers a missing or expired session with "unauthenticated"
    const sent = body.error === "unauthenticated" ? "unauthorized" : body.error;
    const code = KNOWN_CODES.find((c) => c === sent) ?? "server";
    throw new ApiError(code, body.message ?? response.statusText, response.status);
  }

  return response.json().catch(() => undefined);
}

export async function listUsers(signal?: AbortSignal): Promise<AdminUser[]> {
  const body = (await request("/users", { signal })) as { users: AdminUser[] };
  return body.users;
}

export async function changeRole(userId: number, role: Role): Promise<void> {
  await request(`/users/${userId}/role`, { method: "PATCH", body: JSON.stringify({ role }) });
}

export async function removeUser(userId: number): Promise<void> {
  await request(`/users/${userId}/terminate`, { method: "POST" });
}
