// Author(s): Sophia Koshy, Kaitlyn Clevidence, Isabel Sullivan
// Start date: 2026-11-05
// Last updated: 2026-11-28
// P4: Prototype 
// Purpose: builds the Fastify app and receives the repositories through kysely

import Fastify from "fastify"; 
import type { FastifyRequest } from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";

import type { ChartRepository, ChartSort } from "../repositories/ChartRepository.js";
import type { PatientRepository } from "../repositories/PatientRepository.js";
import type { AddendumService } from "../services/AddendumService.js"
import type { AuthService } from "../services/AuthService.js";
import type { AuditService } from "../services/AuditService.js";
import { registerAuditRoutes } from "./routes/audit.js";
import type { AttachmentService } from "../services/AttachmentService.js";
import { registerAttachmentRoutes } from "./routes/attachments.js";
import { registerAddendumRoutes } from "./routes/addenda.js"
import { registerAdminRoutes} from "./routes/admin.js";
import {registerAccountSettingsRoutes} from "./routes/settings.js";
import type { AccountService } from "../services/AccountService.js"
import { registerAccountRoutes } from "./routes/accounts.js";
import { config } from "../config/index.js";
import { registerChartFormRoutes, type ChartFormRouteDeps } from "./routes/chartForm.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerGuard } from "./guard.js";
import { recordChartView, type ChartViewAudit } from "./chartViewAudit.js";


export interface Repositories {
  charts: ChartRepository;
  patients: PatientRepository;
  // Where chart views are logged (FR11). Optional so tests can leave it out.
  audit?: ChartViewAudit;
}

// Services are optional "?" so tests only need charts and patients to keep working
export interface Services {
  accounts?: AccountService;
  addenda?: AddendumService;
  attachments?: AttachmentService;
  auth?: AuthService;
  audit?: AuditService;
}

// = {} keeps existing buildapp calls working (services optional)
// formRoutes is optional so the read-only routes can still be built (and tested)
// without the chart form's services.
export function buildApp(repositories: Repositories, services: Services = {}, formRoutes?: ChartFormRouteDeps) {
  const app = Fastify({
    logger: process.env.NODE_ENV !== "test",
  });

  app.register(cors, {
    origin: config.corsOrigin,
    credentials: true,
  });
  app.register(cookie);
  if (services.auth) {
    registerGuard(app, services.auth, { allowedOrigin: config.corsOrigin });
  }

  // List all charts
  app.get("/charts", { config: { permission: "chart.view" } }, async () => {
    return repositories.charts.listCharts();
  });

  app.get<{ Querystring: { q?: string; from?: string; to?: string; sort?: ChartSort; limit: number; offset: number } }>(
    "/charts/search",
    {
      config: { permission: "chart.view" },
      schema: {
        querystring: {
          type: "object",
          properties: {
            q: { type: "string", maxLength: 100 },
            from: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
            to: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
            sort: { type: "string", enum: ["date-desc", "date-asc", "name-asc", "name-desc"], default: "date-desc" },
            limit: { type: "integer", minimum: 1, maximum: 100, default: 25 },
            offset: { type: "integer", minimum: 0, default: 0 },
          },
        },
      },
    },
    async (request, reply) => {
      const { q = "", from, to, sort = "date-desc", limit, offset } = request.query;
      if (from && to && from > to) {
        return reply.code(400).send({ error: "The start date is after the end date" });
      }
      const tokens = q.trim().split(/\s+/).filter(Boolean).slice(0, 8);
      return repositories.charts.searchCharts({ tokens, from, to, sort, limit, offset });
    },
  );

  // Get one chart
  app.get<{ Params: { id: number } }>(
    "/charts/:id",
    {
      config: { permission: "chart.view" },
      schema: {
        params: {
          type: "object",
          required: ["id"],
          properties: {
            id: {
              type: "integer",
              minimum: 1,
            },
          },
        },
      },
    },
    async (request, reply) => {
      const chart = await repositories.charts.getChartById(
        request.params.id
      );

      if (!chart) {
        return reply.code(404).send({
          error: "Chart not found",
        });
      }

      await recordChartView(repositories.audit, request, request.params.id);
      return chart;
    }
  );

  app.get<{ Querystring: { q: string } }>(
    "/patients/search",
    {
      config: { permission: "patient.search" },
      schema: {
        querystring: {
          type: "object",
          required: ["q"],
          properties: { q: { type: "string", maxLength: 200 } },
        },
      },
    },
    async (request) => {
      const tokens = request.query.q.trim().split(/\s+/).filter(Boolean).slice(0, 8);
      if (tokens.length === 0) return [];
      return repositories.patients.searchByName(tokens);
    }
  );

  // Get one patient
  app.get<{ Params: { id: number } }>(
    "/patients/:id",
    {
      config: { permission: "chart.view" },
      schema: {
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "integer", minimum: 1 } },
        },
      },
    },
    async (request, reply) => {
      const patient = await repositories.patients.getPatientById(
        request.params.id
      );

      if (!patient) {
        return reply.code(404).send({ error: "Patient not found" });
      }

      return patient;
    }
  );

  // List all charts for one patient
  app.get<{ Params: { id: number } }>(
    "/patients/:id/charts",
    {
      config: { permission: "chart.view" },
      schema: {
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "integer", minimum: 1 } },
        },
      },
    },
    async (request, reply) => {
      const patient = await repositories.patients.getPatientById(
        request.params.id
      );

      if (!patient) {
        return reply.code(404).send({ error: "Patient not found" });
      }

      return repositories.charts.listChartsByPatientId(request.params.id);
    }
  );
  if(services.addenda) {
    registerAddendumRoutes(app, services.addenda);
  }
  if (services.attachments) {
    registerAttachmentRoutes(app, services.attachments);
  }
  if (services.accounts) {
  const sessionUserId = (request: FastifyRequest) => request.currentUser?.user_id;

  registerAccountRoutes(app, services.accounts);
  registerAccountSettingsRoutes(app, {
    accounts: services.accounts,
    getActorId: sessionUserId,
  });
  registerAdminRoutes(app, {
    accounts: services.accounts,
    getActorId: sessionUserId,
  });
}
  if (services.auth) {
    registerAuthRoutes(app, services.auth, { secureCookie: config.cookieSecure });
  }
  if (services.audit) {
    registerAuditRoutes(app, services.audit);
  }
  if (formRoutes) registerChartFormRoutes(app, { audit: repositories.audit, ...formRoutes });

  return app;
}
