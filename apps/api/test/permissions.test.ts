// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// P5: MVP
// Purpose: pins down who may do what. This is the role policy in one table, so
// a change to ROLE_PERMISSIONS has to be a change to this test too.

import { describe, expect, it } from "vitest";
import { can, ROLE_PERMISSIONS, type Permission } from "../src/http/permissions.js";

const EVERYTHING: Permission[] = [
  "chart.create", "chart.view", "chart.append", "insights.view", "user.invite", "settings.manage",
];

describe("role permissions", () => {
  it("lets an admin do everything", () => {
    for (const permission of EVERYTHING) expect(can("admin", permission), permission).toBe(true);
  });

  it("lets a provider create, view and append to charts, and see insights, but not invite or change settings", () => {
    expect([...ROLE_PERMISSIONS.provider].sort()).toEqual(
      ["chart.append", "chart.create", "chart.view", "insights.view"]
    );
    expect(can("provider", "user.invite")).toBe(false);
    expect(can("provider", "settings.manage")).toBe(false);
  });

  it("lets a board member see insights and nothing else", () => {
    expect([...ROLE_PERMISSIONS.board]).toEqual(["insights.view"]);
  });

  it("lets a trainee fill in the form and nothing else: no viewing, no appending", () => {
    expect([...ROLE_PERMISSIONS.trainee]).toEqual(["chart.create"]);
    expect(can("trainee", "chart.view")).toBe(false);
    expect(can("trainee", "chart.append")).toBe(false);
  });

  it("only an admin may invite people or change settings", () => {
    for (const role of ["provider", "board", "trainee"] as const) {
      expect(can(role, "user.invite"), role).toBe(false);
      expect(can(role, "settings.manage"), role).toBe(false);
    }
  });
});
