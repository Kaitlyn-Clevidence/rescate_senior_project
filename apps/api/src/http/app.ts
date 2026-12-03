// Author(s): Sophia Koshy, Kaitlyn Clevidence, Isabel Sullivan
// Start date: 2026-11-05
// Last updated: 2026-11-28
// P4: Prototype 
// Purpose: builds the Fastify app and receives the repositories through kysely

import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";

import type { ChartRepository } from "../repositories/ChartRepository.js";
import type { PatientRepository } from "../repositories/PatientRepository.js";
import type { AddendumService } from "../services/AddendumService.js"
import type { AuthService } from "../services/AuthService.js";
import type { AttachmentService } from "../services/AttachmentService.js";
import { registerAttachmentRoutes } from "./routes/attachments.js";
import { registerAddendumRoutes } from "./routes/addenda.js"
import { registerAdminRoutes, demoActorId } from "./routes/admin.js";
import type { AccountService } from "../services/AccountService.js"
import { registerAccountRoutes } from "./routes/accounts.js";
import { config } from "../config/index.js";
import { registerChartFormRoutes, type ChartFormRouteDeps } from "./routes/chartForm.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerGuard } from "./guard.js";


export interface Repositories {
  charts: ChartRepository;
  patients: PatientRepository;
}

// Services are optional "?" so tests only need charts and patients to keep working
export interface Services {
  accounts?: AccountService;
  addenda?: AddendumService;
  attachments?: AttachmentService;
  auth?: AuthService;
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

      return chart;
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
  if(services.accounts){
    registerAccountRoutes(app, services.accounts);
    registerAdminRoutes(app, {
      accounts: services.accounts,
      // No real login exists yet, so the demo header is the only way to say who is asking.
      getActorId: formRoutes?.demoMode ? demoActorId : () => undefined,
    });
  }
  if (services.auth) {
    registerAuthRoutes(app, services.auth, { secureCookie: config.cookieSecure });
  }
  if (formRoutes) registerChartFormRoutes(app, formRoutes);

  return app;
}
