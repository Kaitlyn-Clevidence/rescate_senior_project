// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// P5: MVP
// Purpose: tests the guard on the whole app, built with fakes: no cookie and
// dead sessions are refused, each role reaches only its own routes, public
// routes stay open, a foreign Origin can't change data, the session user (not
// a header) is who acts, and a route that declares nothing can't start.

import Fastify from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { config } from "../src/config/index.js";
import { registerGuard } from "../src/http/guard.js";
import { buildApp } from "../src/http/app.js";
import { SESSION_COOKIE } from "../src/http/routes/auth.js";
import { createChartService } from "../src/services/ChartService.js";
import type { AuthenticatedUser, AuthService } from "../src/services/AuthService.js";
import type { NewChart } from "../src/domain/Chart.js";
import { reportRoutes } from "../src/http/routes/reportRoutes.js";
import type { ReportService } from "../src/services/ReportService.js";

type Role = AuthenticatedUser["role"];

const sessions: Record<string, AuthenticatedUser> = {
  "admin-token": { user_id: 1, email: "a@x.test", name: "Admin", role: "admin", language_preferred: "en" },
  "provider-token": { user_id: 2, email: "p@x.test", name: "Provider", role: "provider", language_preferred: "en" },
  "board-token": { user_id: 6, email: "b@x.test", name: "Board", role: "board", language_preferred: "en" },
  "trainee-token": { user_id: 5, email: "t@x.test", name: "Trainee", role: "trainee", language_preferred: "en" },
};
const tokenFor = (role: Role) => `${role}-token`;

const staff = [
  { user_id: 2, name: "Provider", role: "provider" as const, certifications: null, is_active: true },
];

function makeApp() {
  const inserted: NewChart[] = [];
  const invitedBy: (number | null)[] = [];
  const noteBy: (number | null)[] = [];

  const auth: AuthService = {
    login: async () => ({ ok: false, error: "invalid_credentials" }),
    authenticate: async (token) => sessions[token],
    logout: async () => {},
  };
  const users = {
    findById: async (id: number) => staff.find((s) => s.user_id === id),
    findByIds: async (ids: number[]) => staff.filter((s) => ids.includes(s.user_id)),
    listActive: async () => staff,
  };
  const traumaCauses = { findById: async () => undefined, listActive: async () => [] };
  const chartService = createChartService({
    charts: {
      insertSubmitted: async (chart) => {
        inserted.push(chart);
        return { chart_id: 700, chart_uuid: "uuid-1" };
      },
    },
    patients: { getPatientById: async () => undefined },
    users,
    traumaCauses,
  });

  const app = buildApp(
    {
      charts: {
        listCharts: async () => [], searchCharts: async () => ({ items: [], total: 0 }), getChartById: async () => undefined, listChartsByPatientId: async () => [],
        insertSubmitted: async () => ({ chart_id: 0, chart_uuid: "" }), findById: async () => undefined,
        findByUuid: async () => undefined,
        findNatureOfCallByDateRange: async () => [], findAmbulanceRunsByDateRange: async () => [],
        findClinicVisitsByDateRange: async () => [],
      },
      patients: { getPatientById: async () => undefined, create: async () => { throw new Error("unused"); }, findCandidates: async () => [], searchByName: async () => [] },
    },
    {
      auth,
      accounts: {
        listUsers: async () => ({ ok: false, error: "forbidden" } as const),
        changeRole: async () => ({ ok: false, error: "forbidden" } as const),
        removeUser: async () => ({ ok: false, error: "forbidden" } as const),
        getSettings: async () => ({ ok: false, error: "not_found" } as const),
        invite: async (by) => { invitedBy.push(by); return { ok: true, userId: 9, resent: false }; },
        completeSetup: async () => ({ ok: true }),
        requestPasswordReset: async () => {},
        completePasswordReset: async () => ({ ok: true }),
      },
      addenda: {
        addNote: async (_chart: number, by: number | null) => { noteBy.push(by); return { ok: true, noteId: 3 }; },
        listNotes: async () => ({ ok: true, notes: [] }),
      } as never,
      attachments: {
        upload: async () => { throw new Error("unused"); },
        list: async () => ({ ok: true, attachments: [] }),
        download: async () => ({ ok: false, error: "attachment_not_found" }),
      } as never,
    },
    { chartService, charts: { findById: async () => undefined }, users, traumaCauses }
  );
  return { app, inserted, invitedBy, noteBy };
}

const apps: { close: () => Promise<unknown> }[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});
function start() {
  const made = makeApp();
  apps.push(made.app);
  return made;
}

const as = (role: Role) => ({ cookies: { [SESSION_COOKIE]: tokenFor(role) } });

const validBpCheck = {
  call_type: "clinic",
  nature_of_call: "bp_check",
  encounter_date: "2026-11-28T10:00:00",
  narrative: "Blood pressure check.",
  patient: { new_patient: { estimated_age: 40 } },
  clinic: {},
  sections: {
    crew: [{ user_id: 2 }],
    vitals: [{ recorded_at: "2026-11-28T10:05:00", heart_rate: 72 }],
    consent_forms: [
      { form_type: "consent", language: "es", signer_name: "Maria Lopez", signed_at: "2026-11-28T10:30:00", text_version: 1 },
    ],
  },
};

describe("a request without a valid session", () => {
  it("is refused with 401 when there is no cookie", async () => {
    const { app } = start();

    const res = await app.inject({ method: "GET", url: "/charts" });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "unauthenticated" });
  });

  it("is refused with 401 and the cookie is cleared when the session is dead", async () => {
    const { app } = start();

    const res = await app.inject({ method: "GET", url: "/charts", cookies: { [SESSION_COOKIE]: "expired" } });

    expect(res.statusCode).toBe(401);
    expect(String(res.headers["set-cookie"])).toContain(`${SESSION_COOKIE}=;`);
  });
});

// One route for each permission. An allowed role gets past the guard (any answer
// but 401 or 403, even a 400 for the empty body); a role without it gets 403.
const ROUTES = [
  { name: "chart.view", method: "GET", url: "/charts", allowed: ["admin", "provider"] },
  { name: "chart.view (detail)", method: "GET", url: "/charts/1/detail", allowed: ["admin", "provider"] },
  { name: "chart.view (notes)", method: "GET", url: "/charts/1/notes", allowed: ["admin", "provider"] },
  { name: "chart.view (attachments)", method: "GET", url: "/charts/1/attachments", allowed: ["admin", "provider"] },
  { name: "lookup.view", method: "GET", url: "/form/natures", allowed: ["admin", "provider", "board", "trainee"] },
  { name: "chart.create (lookup)", method: "GET", url: "/form/incident-number", allowed: ["admin", "provider", "trainee"] },
  { name: "patient.search", method: "GET", url: "/patients/search?q=ab", allowed: ["admin", "provider", "trainee"] },
  { name: "chart.create (submit)", method: "POST", url: "/charts", allowed: ["admin", "provider", "trainee"] },
  { name: "chart.append", method: "POST", url: "/charts/1/notes", allowed: ["admin", "provider"] },
  { name: "user.invite", method: "POST", url: "/users/invite", allowed: ["admin"] },
] as const;

describe.each(["admin", "provider", "board", "trainee"] as const)("the %s role", (role) => {
  it.each(ROUTES)("on $name ($method $url)", async ({ method, url, allowed }) => {
    const { app } = start();

    const res = await app.inject({ method, url, ...as(role), payload: method === "POST" ? {} : undefined });

    if ((allowed as readonly string[]).includes(role)) {
      expect([401, 403]).not.toContain(res.statusCode);
    } else {
      expect(res.statusCode).toBe(403);
      expect(res.json()).toEqual({ error: "forbidden" });
    }
  });
});

describe("public routes", () => {
  it("lets anyone try to log in, and reports the failure as the service does", async () => {
    const { app } = start();

    const res = await app.inject({ method: "POST", url: "/auth/login", payload: { email: "a@x.test", password: "nope" } });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "invalid_credentials" });
  });

  it("lets anyone finish account setup", async () => {
    const { app } = start();

    const res = await app.inject({
      method: "POST", url: "/auth/setup",
      payload: { token: "t", name: "New Person", password: "a long enough password" },
    });

    expect(res.statusCode).toBe(204);
  });

  it("lets anyone ask who they are, and says nobody", async () => {
    const { app } = start();

    const res = await app.inject({ method: "GET", url: "/auth/me" });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ error: "unauthenticated" });
  });
});

describe("the Origin check", () => {
  it("refuses a change that comes from another site, even with a valid session", async () => {
    const { app, invitedBy } = start();

    const res = await app.inject({
      method: "POST", url: "/users/invite", ...as("admin"),
      headers: { origin: "https://evil.example" },
      payload: { email: "x@x.test", role: "admin", language: "en" },
    });

    expect(res.statusCode).toBe(403);
    expect(invitedBy).toEqual([]);
  });

  it("refuses a login from another site", async () => {
    const { app } = start();

    const res = await app.inject({
      method: "POST", url: "/auth/login",
      headers: { origin: "https://evil.example" },
      payload: { email: "a@x.test", password: "nope" },
    });

    expect(res.statusCode).toBe(403);
  });

  it("accepts a change from the web app's own address", async () => {
    const { app, invitedBy } = start();

    const res = await app.inject({
      method: "POST", url: "/users/invite", ...as("admin"),
      headers: { origin: config.corsOrigin },
      payload: { email: "x@x.test", role: "admin", language: "en" },
    });

    expect(res.statusCode).toBe(201);
    expect(invitedBy).toEqual([1]);
  });

  it("doesn't restrict reads", async () => {
    const { app } = start();

    const res = await app.inject({ method: "GET", url: "/charts", ...as("admin"), headers: { origin: "https://evil.example" } });

    expect(res.statusCode).toBe(200);
  });
});

describe("who acts", () => {
  it("records the logged-in admin as the inviter", async () => {
    const { app, invitedBy } = start();

    await app.inject({ method: "POST", url: "/users/invite", ...as("admin"), payload: { email: "x@x.test", role: "provider", language: "en" } });

    expect(invitedBy).toEqual([1]);
  });

  it("records the logged-in provider as the author of a note", async () => {
    const { app, noteBy } = start();

    await app.inject({ method: "POST", url: "/charts/1/notes", ...as("provider"), payload: { note: "Follow-up call made.", reason: "Patient called back" } });

    expect(noteBy).toEqual([2]);
  });

  it("uses the session user for a chart, ignoring any header that names someone else", async () => {
    const { app, inserted } = start();

    // The header names the provider (2). The session is a trainee (5), whose chart is practice.
    const res = await app.inject({
      method: "POST", url: "/charts", ...as("trainee"),
      headers: { "x-demo-user": "2" }, payload: validBpCheck,
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "practice_discarded" });
    expect(inserted).toEqual([]);
  });

  it("saves a provider's chart under the provider's own id", async () => {
    const { app, inserted } = start();

    const res = await app.inject({ method: "POST", url: "/charts", ...as("provider"), payload: validBpCheck });

    expect(res.statusCode).toBe(201);
    expect(inserted).toHaveLength(1);
  });
});

describe("the rest of the app", () => {
  it("still answers 404 for an unknown URL, not 401", async () => {
    const { app } = start();

    expect((await app.inject({ method: "GET", url: "/nothing-here" })).statusCode).toBe(404);
  });

  it("lets the browser's CORS preflight through without a cookie", async () => {
    const { app } = start();

    const res = await app.inject({
      method: "OPTIONS", url: "/charts",
      headers: { origin: config.corsOrigin, "access-control-request-method": "GET" },
    });

    expect(res.statusCode).toBe(204);
  });

  it("refuses to start when a route declares neither public nor a permission", async () => {
    const noOne: AuthService = {
      login: async () => ({ ok: false, error: "invalid_credentials" }),
      authenticate: async () => undefined,
      logout: async () => {},
    };
    const bare = Fastify();
    apps.push(bare);
    registerGuard(bare, noOne, { allowedOrigin: "http://x.test" });

    // Fastify may throw as the route is added or when the app becomes ready
    await expect(async () => {
      bare.get("/forgotten", async () => "oops");
      await bare.ready();
    }).rejects.toThrow(/must declare config.public or config.permission/);
  });
});

describe("the insights report route", () => {
  // Registered the same way main.ts does: after buildApp, under /reports
  async function startWithReports() {
    const made = start();
    const reportService = { getDashboard: async () => ({ ok: true }) } as unknown as ReportService;
    await made.app.register(reportRoutes, { prefix: "/reports", reportService });
    return made;
  }

  it("needs a session", async () => {
    const { app } = await startWithReports();

    const res = await app.inject({ method: "GET", url: "/reports/dashboard" });

    expect(res.statusCode).toBe(401);
  });

  it.each([["admin", 200], ["provider", 200], ["board", 200], ["trainee", 403]] as const)(
    "gives the %s role %i",
    async (role, status) => {
      const { app } = await startWithReports();

      const res = await app.inject({ method: "GET", url: "/reports/dashboard", ...as(role) });

      expect(res.statusCode).toBe(status);
    },
  );
});
