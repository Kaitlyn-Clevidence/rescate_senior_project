// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// Last updated: 2026-12-01
// P5: MVP
// Purpose: the one place that says what each role may do. Routes name the
// permission they need, and the guard checks it here. To change who can do
// what, change this table and nothing else.

import type { Role } from "../db/types.js";

export type Permission =
  | "chart.create" 
  | "chart.view" 
  | "chart.append" 
  | "insights.view"
  | "user.invite"
  | "settings.manage";

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: [
    "chart.create",
    "chart.view",
    "chart.append",
    "insights.view",
    "user.invite",
    "settings.manage",
  ],
  provider: ["chart.create", "chart.view", "chart.append", "insights.view"],
  board: ["insights.view"],
  trainee: ["chart.create"],
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
