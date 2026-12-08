// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: the HTTP route for reading the audit log (FR11), admin only.
//
//   GET /audit   newest first. Filters: user_id, action, entity, entity_id,
//                from (inclusive), to (exclusive). Paging: limit, offset.
//
// The route needs the audit.view permission, which only the admin role has
// (src/http/permissions.ts). AuditService checks the role a second time.

import type { FastifyInstance } from "fastify";
import type { AuditService } from "../../services/AuditService.js";
import { ForbiddenError } from "../../services/errors.js";

interface AuditQuery {
  user_id?: number;
  action?: string;
  entity?: string;
  entity_id?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}

const querySchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    user_id: { type: "integer", minimum: 1 },
    action: { type: "string", minLength: 1, maxLength: 50 },
    entity: { type: "string", minLength: 1, maxLength: 50 },
    entity_id: { type: "string", minLength: 1, maxLength: 50 },
    from: { type: "string", format: "date-time" },
    to: { type: "string", format: "date-time" },
    limit: { type: "integer", minimum: 1, maximum: 200, default: 50 },
    offset: { type: "integer", minimum: 0, default: 0 },
  },
} as const;

export function registerAuditRoutes(app: FastifyInstance, audit: AuditService) {
  app.get<{ Querystring: AuditQuery }>(
    "/audit",
    { config: { permission: "audit.view" }, schema: { querystring: querySchema } },
    async (request, reply) => {
      const user = request.currentUser;
      if (!user) return reply.code(401).send({ error: "unauthenticated" });

      const { user_id, action, entity, entity_id, from, to, limit, offset } = request.query;
      const fromDate = from === undefined ? undefined : new Date(from);
      const toDate = to === undefined ? undefined : new Date(to);
      if (fromDate && toDate && fromDate >= toDate) {
        return reply.code(400).send({ error: "The start is not before the end" });
      }

      try {
        return await audit.list(
          { role: user.role },
          {
            ...(user_id !== undefined && { user_id }),
            ...(action !== undefined && { action }),
            ...(entity !== undefined && { entity }),
            ...(entity_id !== undefined && { entity_id }),
            ...(fromDate && { from: fromDate }),
            ...(toDate && { to: toDate }),
          },
          { limit, offset }
        );
      } catch (error) {
        if (error instanceof ForbiddenError) return reply.code(403).send({ error: "forbidden" });
        throw error;
      }
    }
  );
}
