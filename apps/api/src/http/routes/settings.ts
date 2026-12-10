// Author(s): Sophia Koshy
// Start date: 2026-12-09
// Last updated: 2026-12-09
// P5: MVP
// Purpose:

// USER SETTINGS (provider, board, trainee) - ADMIN SETTINGS FOUND UNDER api/src/http/routes/admin.ts

import type { FastifyInstance, FastifyRequest } from "fastify";
import type { AccountService } from "../../services/AccountService.js";

export interface AccountSettingsRouteDeps {
  accounts: AccountService;
  /**
   * Returns the logged-in user's id, or undefined when nobody is logged in.
   * Use the same function the admin routes get, so both read the session the same way.
   */
  getActorId: (request: FastifyRequest) => number | undefined | Promise<number | undefined>;
}

/**
 *   GET /account/settings   (the browser reaches it as /api/account/settings; the Vite proxy strips /api) the logged-in user's own email, name, role and language
 *
 * There is no :userId in the URL on purpose. A person can only ever read their own account.
 * Error bodies look like { error: "<code>", message: "..." }.
 */
export function registerAccountSettingsRoutes(app: FastifyInstance, deps: AccountSettingsRouteDeps) {
  app.get("/account/settings", { config: { permission: "settings.view" } }, async (request, reply) => {
    const userId = await deps.getActorId(request);
    if (userId === undefined) {
      return reply.code(401).send({ error: "unauthorized", message: "Please sign in." });
    }

    const result = await deps.accounts.getSettings(userId);
    if (!result.ok) {
      return reply.code(404).send({ error: "not_found", message: "That account does not exist." });
    }
    return { settings: result.settings };
  });
}
