// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// Last updated: 2026-12-01
// P5: MVP
// Purpose: protects every route. Each route must declare either
// config: { public: true } or config: { permission: "..." }. A route with
// neither stops the app from starting, so a forgotten route can never be
// left open by accident. For each request the guard checks the session
// cookie, the user's role, and (for requests that change data) the Origin.

import type { FastifyInstance } from "fastify";
import type { AuthenticatedUser, AuthService } from "../services/AuthService.js";
import { can, type Permission } from "./permissions.js";
import { readToken, SESSION_COOKIE } from "./routes/auth.js";

declare module "fastify" {
  interface FastifyRequest {
    currentUser: AuthenticatedUser | null;
  }
  interface FastifyContextConfig {
    public?: boolean; 
    permission?: Permission; 
  }
}

export interface GuardOptions {
  allowedOrigin: string; 
}

const CHANGES_DATA = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export function registerGuard(app: FastifyInstance, auth: AuthService, options: GuardOptions) {
  app.decorateRequest("currentUser", null);

  app.addHook("onRoute", (route) => {
    const methods = [route.method].flat();
    if (methods.every((m) => m === "HEAD" || m === "OPTIONS")) return;

    const config = route.config ?? {};
    if (!config.public && !config.permission) {
      throw new Error(
        `${methods.join(",")} ${route.url} must declare config.public or config.permission`
      );
    }
  });

  app.addHook("onRequest", async (request, reply) => {
    if (request.is404 || request.method === "OPTIONS") return;

    if (CHANGES_DATA.has(request.method)) {
      const origin = request.headers.origin;
      if (origin !== undefined && origin !== options.allowedOrigin) {
        return reply.code(403).send({ error: "forbidden" });
      }
    }

    const config = request.routeOptions.config;
    if (config.public) return;

    const token = readToken(request);
    if (!token) return reply.code(401).send({ error: "unauthenticated" });

    const user = await auth.authenticate(token);
    if (!user) {
      reply.clearCookie(SESSION_COOKIE, { path: "/" });
      return reply.code(401).send({ error: "unauthenticated" });
    }

    if (!config.permission || !can(user.role, config.permission)) {
      return reply.code(403).send({ error: "forbidden" });
    }

    request.currentUser = user;
  });
}
