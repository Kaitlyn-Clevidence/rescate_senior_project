// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: writes the audit row for opening a chart (FR11: access logging).
// Routes that send a saved chart back call this once the chart is found.
//
// Like an attachment download, the row is written first and its failure is not
// caught: if the log cannot be written, the chart is not sent, so no patient
// chart is ever served without a record of it. A chart that does not exist is
// not logged, because nothing was shown.

import type { FastifyRequest } from "fastify";
import type { AuditRepository } from "../repositories/AuditRepository.js";
import { originOf } from "./origin.js";

export const CHART_VIEW_ACTION = "chart.view";

export type ChartViewAudit = Pick<AuditRepository, "record">;

// audit is optional so the routes still build (and test) without one; main.ts
// always passes it. Ids only in the row, never chart contents.
export async function recordChartView(
  audit: ChartViewAudit | undefined,
  request: FastifyRequest,
  chartId: number
): Promise<void> {
  if (!audit) return;
  await audit.record({
    user_id: request.currentUser?.user_id ?? null,
    action: CHART_VIEW_ACTION,
    entity: "chart",
    entity_id: chartId,
    ...originOf(request),
  });
}
