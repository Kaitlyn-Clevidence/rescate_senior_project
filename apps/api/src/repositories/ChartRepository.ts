// Author(s): Kaitlyn Clevidence & Sophia Koshy
// Start date: 2026-11-05
// Last updated: 2026-12-02
// Purpose: data layer repository for chart table; 
// contains queries to the chart table and methods to interract with chart

import { sql, type Kysely } from "kysely";
import type { Database } from "../db/types.js";
import type { ChartDetail, NewChart } from "../domain/Chart.js";
import { readChart } from "./chart/readChart.js";
import {
  insertSubmittedChart,
  type SavedChart,
} from "./chart/insertSubmitted.js";
import type {
  AmbulanceRunRecord,
  ChartNatureOfCallRecord,
  ClinicVisitRecord,
  DateRange,
} from "../services/ReportService.js";

// One row of the chart list. The full chart is the Chart type in domain/.
export interface ChartSummary {
  chart_id: number;
  encounter_date: Date;
  nature_of_call: string;
  patient_name: string;
}

export interface ChartRepository {
  listCharts(): Promise<ChartSummary[]>;
  getChartById(id: number): Promise<ChartSummary | undefined>;
  listChartsByPatientId(patientId: number): Promise<ChartSummary[]>;
  // Saves a whole submitted chart in one transaction. Insert only: there is
  // deliberately no update or delete (FR12).
  insertSubmitted(chart: NewChart): Promise<SavedChart>;
  // A whole saved chart, put back together from every table it was written to.
  findById(chartId: number): Promise<ChartDetail | undefined>;
  findByUuid(chartUuid: string): Promise<ChartDetail | undefined>;
    findNatureOfCallByDateRange(range: DateRange): Promise<ChartNatureOfCallRecord[]>;
  findAmbulanceRunsByDateRange(range: DateRange): Promise<AmbulanceRunRecord[]>;
  findClinicVisitsByDateRange(range: DateRange): Promise<ClinicVisitRecord[]>;
}

export function createChartRepository(
  db: Kysely<Database>
): ChartRepository {
  // shared base SELECT;  each call starts fresh
  const baseQuery = () =>
    db
      .selectFrom("charts")
      .innerJoin("patients", "patients.patient_id", "charts.patient_id")
      .select([
        "charts.chart_id",
        "charts.encounter_date",
        "charts.nature_of_call",
        sql<string>`concat(patients.first_name, ' ', patients.last_name)`.as(
          "patient_name"
        ),
      ]);

  return {
    listCharts: () =>
      baseQuery().orderBy("charts.encounter_date", "desc").execute(),

    getChartById: (id: number) =>
      baseQuery().where("charts.chart_id", "=", id).executeTakeFirst(),

    listChartsByPatientId: (patientId: number) =>
      baseQuery()
        .where("charts.patient_id", "=", patientId)
        .orderBy("charts.encounter_date", "desc")
        .execute(),

    insertSubmitted: (chart: NewChart) => insertSubmittedChart(db, chart),

    findById: (chartId: number) => readChart(db, { chart_id: chartId }),
    findByUuid: (chartUuid: string) => readChart(db, { chart_uuid: chartUuid }),

    //for dashboard 
    findNatureOfCallByDateRange: async ({ from, to }: DateRange) => {
      const rows = await db
        .selectFrom("charts")
        .select("charts.nature_of_call")
        .where("charts.encounter_date", ">=", from)
        .where("charts.encounter_date", "<", to)
        .execute();
      return rows.map((r) => ({ natureOfCall: r.nature_of_call }));
    },

    findAmbulanceRunsByDateRange: async ({ from, to }: DateRange) => {
      const rows = await db
        .selectFrom("ambulance_calls")
        .innerJoin("charts", "charts.chart_id", "ambulance_calls.chart_id")
        .select([
          "ambulance_calls.dispatch_at",
          "ambulance_calls.enroute_at",
          "ambulance_calls.arrive_scene_at",
          "ambulance_calls.patient_contact_at",
          "ambulance_calls.depart_scene_at",
        ])
        .where("charts.encounter_date", ">=", from)
        .where("charts.encounter_date", "<", to)
        .execute();
      return rows.map((r) => ({
        dispatchedAt: r.dispatch_at,
        enrouteAt: r.enroute_at,
        arriveSceneAt: r.arrive_scene_at,
        patientContactAt: r.patient_contact_at,
        departSceneAt: r.depart_scene_at,
      }));
    },

    findClinicVisitsByDateRange: async ({ from, to }: DateRange) => {
      const rows = await db
        .selectFrom("clinic_visits")
        .innerJoin("charts", "charts.chart_id", "clinic_visits.chart_id")
        .select([
          "clinic_visits.intake_time",
          "clinic_visits.discharge_time",
          "clinic_visits.reason_for_visit",
        ])
        .where("clinic_visits.intake_time", ">=", from)
        .where("clinic_visits.intake_time", "<", to)
        .execute();
      return rows.map((r) => ({
        // the where clauses above guarantee intake_time is not null
        intakeTime: r.intake_time as Date,
        dischargeTime: r.discharge_time,
        reasonForVisit: r.reason_for_visit,
      }));
    },
  };
}