// Author(s): Sophia Koshy
// Start date: 2026-12-02
// Last updated: 2026-12-02
// P5: MVP
// Purpose: tests the admin routes with a fake AccountService,
import { afterEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import type { AccountService, AdminActionResult, ListUsersResult } from "../src/services/AccountService.js";
import { demoActorId, registerAdminRoutes } from "../src/http/routes/admin.js";

function buildApp(options: {
  actorId?: number;
  list?: ListUsersResult;
  action?: AdminActionResult;
}) {
  const calls: unknown[][] = [];
  const unused = async (): Promise<never> => {
    throw new Error("not used by the admin routes");
  };
  const accounts: AccountService = {
    invite: unused,
    completeSetup: unused,
    getSettings: async () => ({ ok: false, error: "not_found" } as const),
    requestPasswordReset: async () => {},
    completePasswordReset: unused,
    listUsers: async (actorId) => {
      calls.push(["listUsers", actorId]);
      return options.list ?? { ok: true, users: [] };
    },
    changeRole: async (actorId, userId, role) => {
      calls.push(["changeRole", actorId, userId, role]);
      return options.action ?? { ok: true };
    },
    removeUser: async (actorId, userId) => {
      calls.push(["removeUser", actorId, userId]);
      return options.action ?? { ok: true };
    },
  };

  const app = Fastify();
  registerAdminRoutes(app, { accounts, getActorId: () => options.actorId });
  return { app, calls };
}

let app: FastifyInstance;
afterEach(async () => {
  await app.close();
});

describe("GET /admin/users", () => {
  it("returns 401 when nobody is logged in", async () => {
    ({ app } = buildApp({ actorId: undefined }));
    const res = await app.inject({ method: "GET", url: "/admin/users" });
    expect(res.statusCode).toBe(401);
  });

  it("returns the users for an admin", async () => {
    const users = [{ user_id: 1, name: "Ada", email: "a@x.org", role: "admin" as const, status: "active" as const }];
    ({ app } = buildApp({ actorId: 1, list: { ok: true, users } }));

    const res = await app.inject({ method: "GET", url: "/admin/users" });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ users });
  });

  it("returns 403 when the service says forbidden", async () => {
    ({ app } = buildApp({ actorId: 2, list: { ok: false, error: "forbidden" } }));
    const res = await app.inject({ method: "GET", url: "/admin/users" });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("forbidden");
  });
});

describe("PATCH /admin/users/:userId/role", () => {
  it("changes the role, passing the actor and target to the service", async () => {
    let calls: unknown[][];
    ({ app, calls } = buildApp({ actorId: 1 }));

    const res = await app.inject({ method: "PATCH", url: "/admin/users/2/role", payload: { role: "board" } });

    expect(res.statusCode).toBe(200);
    expect(calls).toEqual([["changeRole", 1, 2, "board"]]);
  });

  it("rejects a role that does not exist", async () => {
    ({ app } = buildApp({ actorId: 1 }));
    const res = await app.inject({ method: "PATCH", url: "/admin/users/2/role", payload: { role: "superuser" } });
    expect(res.statusCode).toBe(400);
  });

  it("returns 409 when an admin targets themselves", async () => {
    ({ app } = buildApp({ actorId: 1, action: { ok: false, error: "cannot_modify_self" } }));
    const res = await app.inject({ method: "PATCH", url: "/admin/users/1/role", payload: { role: "trainee" } });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe("cannot_modify_self");
  });

  it("returns 404 for an unknown user", async () => {
    ({ app } = buildApp({ actorId: 1, action: { ok: false, error: "not_found" } }));
    const res = await app.inject({ method: "PATCH", url: "/admin/users/99/role", payload: { role: "board" } });
    expect(res.statusCode).toBe(404);
  });
});

describe("POST /admin/users/:userId/terminate", () => {
  it("removes (terminates) the account", async () => {
    let calls: unknown[][];
    ({ app, calls } = buildApp({ actorId: 1 }));

    const res = await app.inject({ method: "POST", url: "/admin/users/2/terminate" });

    expect(res.statusCode).toBe(200);
    expect(calls).toEqual([["removeUser", 1, 2]]);
  });

  it("returns 401 when nobody is logged in", async () => {
    ({ app } = buildApp({ actorId: undefined }));
    const res = await app.inject({ method: "POST", url: "/admin/users/2/terminate" });
    expect(res.statusCode).toBe(401);
  });

  it("rejects a non-numeric user id", async () => {
    ({ app } = buildApp({ actorId: 1 }));
    const res = await app.inject({ method: "POST", url: "/admin/users/abc/terminate" });
    expect(res.statusCode).toBe(400);
  });
});

describe("demoActorId", () => {
  const request = (header: string | string[] | undefined) =>
    ({ headers: { "x-demo-user": header } }) as unknown as FastifyRequest;

  it("reads the user id from the X-Demo-User header", () => {
    expect(demoActorId(request("5"))).toBe(5);
  });

  it("treats a missing header as nobody", () => {
    expect(demoActorId(request(undefined))).toBe(undefined);
  });

  it("treats anything that is not a positive whole number as nobody", () => {
    expect(demoActorId(request("abc"))).toBe(undefined);
    expect(demoActorId(request("0"))).toBe(undefined);
    expect(demoActorId(request("-3"))).toBe(undefined);
    expect(demoActorId(request("1.5"))).toBe(undefined);
    expect(demoActorId(request(""))).toBe(undefined);
  });
});
