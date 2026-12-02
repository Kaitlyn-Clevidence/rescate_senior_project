// Author(s): Kaitlyn Clevidence
// Start date: 2026-12-01
// Last updated: 2026-12-01
// P5: MVP
// Purpose: HTTP routes for login. POST /auth/login starts a session and sets
// the cookie, POST /auth/logout ends it, GET /auth/me says who is logged in

import rateLimit from "@fastify/rate-limit";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { AuthenticatedUser, AuthService } from "../../services/AuthService.js";
import { ROLE_PERMISSIONS } from "../permissions.js";

export const SESSION_COOKIE = "rescate_session";

export interface AuthRouteOptions {
  secureCookie: boolean; 
}

interface LoginBody {
  email: string;
  password: string;
}

const loginSchema = {
  body: {
    type: "object",
    required: ["email", "password"],
    properties: {
      email: { type: "string", format: "email", maxLength: 255 },
      password: { type: "string", minLength: 1, maxLength: 200 },
    },
  },
} as const;

// What the web app is told about whoever is logged in: who they are, and what
// they may do. The permissions come from the one table in permissions.ts, so
// the web app never keeps a second copy that could drift.
function sessionBody(user: AuthenticatedUser) {
  return { user, permissions: ROLE_PERMISSIONS[user.role] };
}

export function readToken(request: FastifyRequest): string | undefined {
  return request.cookies[SESSION_COOKIE];
}

export function registerAuthRoutes(
  app: FastifyInstance,
  auth: AuthService,
  options: AuthRouteOptions
) {
  app.register(async (scope) => {
    await scope.register(rateLimit, { global: false });

    scope.post<{ Body: LoginBody }>(
      "/auth/login",
      {
        schema: loginSchema,
        config: { public: true, rateLimit: { max: 10, timeWindow: "1 minute" } },
      },
      async (request, reply) => {
        reply.header("cache-control", "no-store");

        const oldToken = readToken(request);
        if (oldToken) await auth.logout(oldToken);

        const result = await auth.login({
          email: request.body.email,
          password: request.body.password,
          ip: request.ip,
          userAgent: request.headers["user-agent"],
        });

        if (!result.ok) {
          return reply.code(401).send({ error: result.error });
        }

        reply.setCookie(SESSION_COOKIE, result.token, {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          secure: options.secureCookie,
          expires: result.expiresAt,
        });
        return sessionBody(result.user);
      }
    );

    scope.post("/auth/logout", { config: { public: true } }, async (request, reply) => {
        reply.header("cache-control", "no-store");
        const token = readToken(request);
        if (token) await auth.logout(token);
        reply.clearCookie(SESSION_COOKIE, { path: "/" });
        return reply.code(204).send();
        });

    scope.get("/auth/me", { config: { public: true } }, async (request, reply) => {
        reply.header("cache-control", "no-store");
        const token = readToken(request);
        if (!token) return reply.code(401).send({ error: "unauthenticated" });

        const user = await auth.authenticate(token);
        if (!user) {
            reply.clearCookie(SESSION_COOKIE, { path: "/" });
            return reply.code(401).send({ error: "unauthenticated" });
        }
        return sessionBody(user);
    });
  });
}   