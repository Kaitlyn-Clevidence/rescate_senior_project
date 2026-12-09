// Author(s): Sophia Koshy
// Start date: 2026-12-02
// Last updated: 2026-12-02
// P5: MVP
// Purpose: the admin routes for the settings page

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ASSIGNABLE_ROLES, type AccountService, type AdminError } from "../../services/AccountService.js";
import type { Role } from "../../repositories/UserRepository.js";

export interface AdminRouteDeps {
  accounts: AccountService;
  getActorId: (request: FastifyRequest) => number | undefined | Promise<number | undefined>;
}

export function demoActorId(request: FastifyRequest): number | undefined {
  const raw = request.headers["x-demo-user"];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(value);
  return value !== undefined && Number.isInteger(id) && id > 0 ? id : undefined;
}

const ERROR_STATUS: Record<AdminError, number> = {
  forbidden: 403,
  not_found: 404,
  cannot_modify_self: 409,
};

const ERROR_MESSAGE: Record<AdminError, string> = {
  forbidden: "Only admins can do this.",
  not_found: "That user does not exist.",
  cannot_modify_self: "You cannot change or remove your own account.",
};

const userIdParams = {
  type: "object",
  required: ["userId"],
  properties: { userId: { type: "integer", minimum: 1 } },
} as const;

export function registerAdminRoutes(app: FastifyInstance, deps: AdminRouteDeps) {
  async function actorOrReply(request: FastifyRequest, reply: FastifyReply): Promise<number | undefined> {
    const actorId = await deps.getActorId(request);
    if (actorId === undefined) {
      await reply.code(401).send({ error: "unauthorized", message: "Please sign in." });
    }
    return actorId;
  }

  function fail(reply: FastifyReply, error: AdminError) {
    return reply.code(ERROR_STATUS[error]).send({ error, message: ERROR_MESSAGE[error] });
  }

  app.get("/api/admin/users", {config: {permission: 'user.manage'}}, async (request, reply) => {
    const actorId = await actorOrReply(request, reply);
    if (actorId === undefined) return reply;

    const result = await deps.accounts.listUsers(actorId);
    if (!result.ok) return fail(reply, result.error);
    return { users: result.users };
  });

  // app.patch<{ Params: { userId: number }; Body: { role: Role } }>(
  //   "/api/admin/users/:userId/role",
  //   {
  //     schema: {
  //       params: userIdParams,
  //       body: {
  //         type: "object",
  //         required: ["role"],
  //         properties: { role: { type: "string", enum: [...ASSIGNABLE_ROLES] } },
  //         additionalProperties: false,
  //       },
  //     },
  //   },
  //   async (request, reply) => {
  //     const actorId = await actorOrReply(request, reply);
  //     if (actorId === undefined) return reply;

  //     const result = await deps.accounts.changeRole(actorId, request.params.userId, request.body.role);
  //     if (!result.ok) return fail(reply, result.error);
  //     return { ok: true };
  //   },
  // );

    app.patch<{ Params: { userId: number }; Body: { role: Role } }>("/api/admin/users/:userId/role",{
      config: { permission: "user.manage" },
      schema: {
        params: userIdParams,
        body: {
          type: "object",
          required: ["role"],
          properties: { role: { type: "string", enum: [...ASSIGNABLE_ROLES] } },
          additionalProperties: false,
        },
      },
    },
    async (request, reply) => {
      const actorId = await actorOrReply(request, reply);
      if (actorId === undefined) return reply;

      const result = await deps.accounts.changeRole(actorId, request.params.userId, request.body.role);
      if (!result.ok) return fail(reply, result.error);
      return { ok: true };
    },
  );


  app.post<{ Params: { userId: number } }>("/api/admin/users/:userId/terminate", {
      config: { permission: "user.manage" },
      schema: { params: userIdParams } },
    async (request, reply) => {
      const actorId = await actorOrReply(request, reply);
      if (actorId === undefined) return reply;

      const result = await deps.accounts.removeUser(actorId, request.params.userId);
      if (!result.ok) return fail(reply, result.error);
      return { ok: true };
    },
  );
}
