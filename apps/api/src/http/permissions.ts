// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// Last updated: 2026-12-01
// P5: MVP
// Purpose: the one place that says what each role may do. Routes name the
// permission they need, and the guard checks it here. To change who can do
// what, change this table and nothing else.

import type { Role } from "../db/types.js";

// lookup.view is for reference data that holds no patient information (the nature
// labels), so every role has it. patient.search finds an existing patient by name
// when filling in a chart, without giving access to anyone's saved chart.
export type Permission =
  | "chart.create" 
  | "chart.view" 
  | "chart.append" 
  | "insights.view"
  | "lookup.view"
  | "patient.search"
  | "audit.view"
  | "user.invite"
  | "user.manage"
  | "settings.view"
  | "settings.manage";

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  admin: [
    "chart.create",
    "chart.view",
    "chart.append",
    "insights.view",
    "lookup.view",
    "patient.search",
    "audit.view",
    "user.invite",
    "user.manage",
    "settings.manage",
    "settings.view"
  ],
  provider: ["chart.create", "chart.view", "chart.append", "insights.view", "lookup.view", "patient.search", "settings.view"],
  board: ["insights.view", "lookup.view", "settings.view"],
  trainee: ["chart.create", "lookup.view", "patient.search", "settings.view"],
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
