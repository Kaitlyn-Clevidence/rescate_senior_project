// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: the routes the chart form uses: the lookups it fills its pick lists
// from, and the route that submits a chart. The routes only translate HTTP to
// and from the service; the rules are in ChartService.
//
//   GET  /form/incident-number  a fresh, server-made incident number
//   GET  /form/natures          the 21 natures, with both labels and short-form flag
//   GET  /form/definition       which sections a chart needs for a given selection
//   GET  /form/fields           every field of every section: type, choices, limits
//   GET  /form/trauma-causes    the trauma cause pick list
//   GET  /form/staff            active staff (crew picker, demo user picker)    [demo only]
//   POST /charts                submit a chart                                  [demo only]
//   GET  /charts/:id/detail     a saved chart with every section                [demo only]
//
// DEMO ONLY: there is no login yet. The two routes marked [demo only] need
// DEMO_MODE=true, and POST /charts needs an X-Demo-User header (a user id) to
// know who is submitting. With the flag off they answer 403, so they fail closed.

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { NATURES_OF_CALL, type CallType, type NatureOfCall } from "../../domain/Chart.js";
import type { ChartRepository } from "../../repositories/ChartRepository.js";
import type { TraumaCauseRepository } from "../../repositories/TraumaCauseRepository.js";
import type { Role, UserRepository } from "../../repositories/UserRepository.js";
import type { ChartService, Actor } from "../../services/ChartService.js";
import { ForbiddenError, ValidationError, type Issue } from "../../services/errors.js";
import { describeFields, parseSubmission } from "../submissionParser.js";

export interface ChartFormRouteDeps {
  chartService: ChartService;
  charts: Pick<ChartRepository, "findById">;
  users: Pick<UserRepository, "findById" | "listActive">;
  traumaCauses: Pick<TraumaCauseRepository, "listActive">;
  demoMode: boolean;
}

const ROLES: Role[] = ["admin", "provider", "board", "trainee"];
const DATABASE_REJECTED = new Set([1048, 1264, 1265, 1292, 1366, 1406, 1452, 3819]);

function parseBool(value: unknown): boolean | undefined {
  if (value === undefined) return false;
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
}

export function registerChartFormRoutes(app: FastifyInstance, deps: ChartFormRouteDeps) {
  const { chartService, charts, users, traumaCauses, demoMode } = deps;

  function demoOnly(reply: FastifyReply): boolean {
    if (demoMode) return true;
    reply.code(403).send({
      error: "demo_mode_disabled",
      message: "This route needs DEMO_MODE=true until real login exists",
    });
    return false;
  }

  async function demoActor(request: FastifyRequest, reply: FastifyReply): Promise<Actor | undefined> {
    const header = request.headers["x-demo-user"];
    const text = Array.isArray(header) ? header[0] : header;
    const id = text !== undefined && /^[1-9]\d*$/.test(text) ? Number(text) : undefined;
    if (id === undefined) {
      reply.code(401).send({ error: "demo_user_required", message: "Send the X-Demo-User header with a user id" });
      return undefined;
    }
    const user = await users.findById(id);
    if (!user || !user.is_active) {
      reply.code(401).send({ error: "unknown_demo_user", message: "No active user has that id" });
      return undefined;
    }
    return { user_id: user.user_id, role: user.role };
  }

  const invalidRequest = (reply: FastifyReply, issues: Issue[]) =>
    reply.code(400).send({ error: "invalid_request", issues });

  // ---- lookups ----
  app.get("/form/natures", async () => chartService.listNatures());

  app.get("/form/incident-number", async () => ({ incident_number: chartService.newIncidentNumber() }));

  app.get<{ Querystring: Record<string, string | undefined> }>("/form/definition", async (request, reply) => {
    const q = request.query;
    const issues: Issue[] = [];
    if (q.call_type !== "clinic" && q.call_type !== "ambulance") {
      issues.push({ field: "call_type", code: "invalid_option", message: "call_type must be clinic or ambulance" });
    }
    if (!NATURES_OF_CALL.includes(q.nature as NatureOfCall)) {
      issues.push({ field: "nature", code: "invalid_option", message: "nature is not a nature of call" });
    }
    const flags: Record<string, boolean | undefined> = {};
    for (const name of ["transport", "full_chart", "vehicle_accident", "ama"]) {
      flags[name] = parseBool(q[name]);
      if (flags[name] === undefined) {
        issues.push({ field: name, code: "invalid_type", message: `${name} must be true or false` });
      }
    }
    if (issues.length > 0) return invalidRequest(reply, issues);

    return chartService.describeForm(q.call_type as CallType, q.nature as NatureOfCall, {
      transport: flags.transport,
      full_chart: flags.full_chart,
      vehicle_accident: flags.vehicle_accident,
      ama: flags.ama,
    });
  });

  app.get("/form/fields", async () => describeFields());

  app.get("/form/trauma-causes", async () => traumaCauses.listActive());

  app.get<{ Querystring: { role?: string } }>("/form/staff", async (request, reply) => {
    if (!demoOnly(reply)) return;
    const role = request.query.role;
    if (role !== undefined && !ROLES.includes(role as Role)) {
      return invalidRequest(reply, [{ field: "role", code: "invalid_option", message: `role must be one of: ${ROLES.join(", ")}` }]);
    }
    return users.listActive(role as Role | undefined);
  });

  // ---- read a saved chart back ----
  app.get<{ Params: { id: number } }>(
    "/charts/:id/detail",
    {
      schema: {
        params: {
          type: "object",
          required: ["id"],
          properties: { id: { type: "integer", minimum: 1 } },
        },
      },
    },
    async (request, reply) => {
      if (!demoOnly(reply)) return;
      const chart = await charts.findById(request.params.id);
      if (!chart) return reply.code(404).send({ error: "Chart not found" });
      return chart;
    }
  );

  // ---- submit a chart ----
  app.post("/charts", async (request, reply) => {
    if (!demoOnly(reply)) return;
    const actor = await demoActor(request, reply);
    if (!actor) return;

    const parsed = parseSubmission(request.body);
    if (!parsed.ok) return reply.code(422).send({ error: "validation_failed", issues: parsed.issues });

    try {
      const result = await chartService.submit(actor, parsed.value);
      if (result.status === "saved") return reply.code(201).send(result);
      return reply.code(200).send(result);
    } catch (error) {
      if (error instanceof ValidationError) {
        return reply.code(422).send({ error: "validation_failed", issues: error.issues });
      }
      if (error instanceof ForbiddenError) {
        return reply.code(403).send({ error: "forbidden", message: error.message });
      }
      const errno = (error as { errno?: number }).errno;
      if (errno !== undefined && DATABASE_REJECTED.has(errno)) {
        request.log.warn({ errno }, "the database rejected a chart value the checks let through");
        return reply.code(422).send({
          error: "database_rejected_value",
          message: "The database did not accept one of the values in this chart",
        });
      }
      request.log.error(error);
      return reply.code(500).send({ error: "internal_error", message: "The chart could not be saved" });
    }
  });
}
