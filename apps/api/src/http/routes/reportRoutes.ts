// Author(s): Sophia Koshy 
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP 
// Purpose: HTTP routes for dashboard reports

import type { FastifyInstance } from "fastify";
import { InvalidDateRangeError, type ReportService } from "../../services/ReportService.js";

interface DashboardQuery {
  startDate?: string;
  endDate?: string;
}

const dateOnly = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } as const;

/**
 * Register with a prefix:
 *   app.register(reportRoutes, { prefix: "/api/reports", reportService })
 * which exposes GET /api/reports/dashboard?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
 * Both params are optional; the service defaults to the last 7 days.
 */
export async function reportRoutes(app: FastifyInstance, opts: { reportService: ReportService }) {
  app.get<{ Querystring: DashboardQuery }>(
    "/dashboard",
    {
      // Malformed dates are rejected by Fastify with a 400 and a { message } body.
      schema: {
        querystring: {
          type: "object",
          properties: { startDate: dateOnly, endDate: dateOnly },
          additionalProperties: false,
        },
      },
    },
    async (request, reply) => {
      try {
        return await opts.reportService.getDashboard(request.query);
      } catch (err) {
        // Reversed range, range over 366 days, impossible date such as 2026-02-31
        if (err instanceof InvalidDateRangeError) {
          return reply.code(400).send({ message: err.message });
        }
        throw err;
      }
    },
  );
}