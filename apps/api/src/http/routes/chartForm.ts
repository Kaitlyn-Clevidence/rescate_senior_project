// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// Last updated: 12-06-2026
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
//   GET  /form/staff            active staff (the crew picker)
//   POST /charts                submit a chart, as the logged-in user. JSON, or
//                               multipart (chart JSON + files) to save notes/files with it
//   GET  /charts/:id/detail     a saved chart with every section
//
// Every route needs a login (see src/http/guard.ts). The lookups and POST /charts
// need the chart.create permission; reading a saved chart needs chart.view.

import multipart from "@fastify/multipart";
import type { FastifyInstance, FastifyReply } from "fastify";
import { NATURES_OF_CALL, type CallType, type NatureOfCall } from "../../domain/Chart.js";
import type { ChartRepository } from "../../repositories/ChartRepository.js";
import type { TraumaCauseRepository } from "../../repositories/TraumaCauseRepository.js";
import type { Role, UserRepository } from "../../repositories/UserRepository.js";
import { MAX_ATTACHMENT_BYTES } from "../../services/AttachmentService.js";
import { MAX_FILES, type ChartService, type Actor } from "../../services/ChartService.js";
import { ForbiddenError, ValidationError, type Issue } from "../../services/errors.js";
import { recordChartView, type ChartViewAudit } from "../chartViewAudit.js";
import { originOf } from "../origin.js";
import { describeFields, parseSubmission } from "../submissionParser.js";

export interface ChartFormRouteDeps {
  chartService: ChartService;
  charts: Pick<ChartRepository, "findById">;
  users: Pick<UserRepository, "listActive">;
  traumaCauses: Pick<TraumaCauseRepository, "listActive">;
  audit?: ChartViewAudit; // chart views are logged here (FR11)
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
  const { chartService, charts, users, traumaCauses, audit } = deps;

  // The form lookups and POST /charts need chart.create. Who is logged in is set
  // on the request by the guard (src/http/guard.ts).
  const createOnly = { config: { permission: "chart.create" as const } };

  const invalidRequest = (reply: FastifyReply, issues: Issue[]) =>
    reply.code(400).send({ error: "invalid_request", issues });

  // ---- lookups ----
  // Labels only, no patient data, so any role may read them (the dashboard needs them too).
  app.get("/form/natures", { config: { permission: "lookup.view" } }, async () => chartService.listNatures());

  app.get("/form/incident-number", createOnly, async () => ({ incident_number: chartService.newIncidentNumber() }));

  app.get<{ Querystring: Record<string, string | undefined> }>("/form/definition", createOnly, async (request, reply) => {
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

  app.get("/form/fields", createOnly, async () => describeFields());

  app.get("/form/trauma-causes", createOnly, async () => traumaCauses.listActive());

  app.get<{ Querystring: { role?: string } }>("/form/staff", createOnly, async (request, reply) => {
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
      const chart = await charts.findById(request.params.id);
      if (!chart) return reply.code(404).send({ error: "Chart not found" });
      await recordChartView(audit, request, request.params.id);
      return chart;
    }
  );

  // ---- submit a chart ----
  app.register(async (scope) => {
    await scope.register(multipart, { limits: { fileSize: MAX_ATTACHMENT_BYTES, files: MAX_FILES, fields: 2 } });
    scope.post("/charts", createOnly, async (request, reply) => {
      const user = request.currentUser;
      if (!user) return reply.code(401).send({ error: "unauthenticated" });
      const actor: Actor = { user_id: user.user_id, role: user.role };

      let raw: unknown = request.body;
      const files: { data: Buffer; originalName: string | null }[] = [];
      if (request.isMultipart()) {
        let chartField: string | undefined;
        try {
          for await (const part of request.parts()) {
            if (part.type === "file") files.push({ data: await part.toBuffer(), originalName: part.filename || null });
            else if (part.fieldname === "chart" && typeof part.value === "string") chartField = part.value;
          }
        } catch (error) {
          const code = (error as { code?: string }).code;
          if (code === "FST_REQ_FILE_TOO_LARGE") return reply.code(413).send({ error: "file_too_large" });
          if (code === "FST_FILES_LIMIT") return reply.code(413).send({ error: "too_many_files" });
          throw error;
        }
        try {
          raw = chartField === undefined ? undefined : JSON.parse(chartField);
        } catch {
          return reply.code(400).send({ error: "invalid_request", message: "The chart field is not valid JSON" });
        }
      }

      let notes: string[] | undefined;
      if (raw && typeof raw === "object" && !Array.isArray(raw) && "notes" in raw) {
        const { notes: rawNotes, ...rest } = raw as Record<string, unknown>;
        if (!Array.isArray(rawNotes) || rawNotes.some((n) => typeof n !== "string")) {
          return reply.code(422).send({ error: "validation_failed", issues: [{ field: "notes", code: "invalid_type", message: "notes must be a list of text" }] });
        }
        notes = rawNotes as string[];
        raw = rest;
      }

      const parsed = parseSubmission(raw);
      if (!parsed.ok) return reply.code(422).send({ error: "validation_failed", issues: parsed.issues });

      try {
        const result = await chartService.submit(actor, parsed.value, { notes, files, origin: originOf(request) });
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
  });
}
