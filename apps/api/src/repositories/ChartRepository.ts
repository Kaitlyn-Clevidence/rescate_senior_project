// Author(s): Kaitlyn Clevidence & Sophia Koshy
// Start date: 2026-11-05
// Last updated: 2026-12-02
// Purpose: data layer repository for chart table; 
// contains queries to the chart table and methods to interract with chart

import { sql, type Kysely, type SelectQueryBuilder } from "kysely";
import type { Database } from "../db/types.js";
import type { ChartDetail, NewChart } from "../domain/Chart.js";
import { NATURE_LABELS } from "../domain/natureLabels.js";
import { readChart } from "./chart/readChart.js";
import type { AuditOrigin } from "./auditWriter.js";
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

export interface ChartSummary {
  chart_id: number;
  encounter_date: Date;
  nature_of_call: string;
  incident_number?: string | null;
  patient_name: string;
  birth_date?: Date | null;
  estimated_age?: number | null;
}

export type ChartSort = "date-desc" | "date-asc" | "name-asc" | "name-desc";

export interface ChartSearch {
  tokens: string[]; 
  from?: string; 
  to?: string; 
  sort: ChartSort;
  limit: number;
  offset: number;
}

export interface ChartSearchResult {
  items: ChartSummary[];
  total: number; 
}

export interface ChartRepository {
  listCharts(): Promise<ChartSummary[]>;
  searchCharts(search: ChartSearch): Promise<ChartSearchResult>;
  getChartById(id: number): Promise<ChartSummary | undefined>;
  listChartsByPatientId(patientId: number): Promise<ChartSummary[]>;
  insertSubmitted(chart: NewChart, origin?: AuditOrigin): Promise<SavedChart>;
  findById(chartId: number): Promise<ChartDetail | undefined>;
  findByUuid(chartUuid: string): Promise<ChartDetail | undefined>;
  findNatureOfCallByDateRange(range: DateRange): Promise<ChartNatureOfCallRecord[]>;
  findAmbulanceRunsByDateRange(range: DateRange): Promise<AmbulanceRunRecord[]>;
  findClinicVisitsByDateRange(range: DateRange): Promise<ClinicVisitRecord[]>;
}

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const naturesTitled = (token: string): string[] =>
  Object.entries(NATURE_LABELS)
    .filter(([, label]) => plain(label.en).includes(plain(token)) || plain(label.es).includes(plain(token)))
    .map(([code]) => code);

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
        "charts.incident_number",
        "patients.birth_date",
        "patients.estimated_age",
        sql<string>`TRIM(CONCAT_WS(' ', patients.first_name, patients.last_name))`.as(
          "patient_name"
        ),
      ]);

  const applyFilters = <O>(
    query: SelectQueryBuilder<Database, "charts" | "patients", O>,
    search: ChartSearch,
  ) => {
    let filtered = query;
    if (search.from) filtered = filtered.where("charts.encounter_date", ">=", new Date(`${search.from}T00:00:00`));
    if (search.to) {
      filtered = filtered.where(sql<boolean>`charts.encounter_date < DATE_ADD(${search.to}, INTERVAL 1 DAY)`);
    }
    for (const token of search.tokens) {
      if (/^\d{1,3}$/.test(token)) {
        filtered = filtered.where(
          sql<boolean>`COALESCE(TIMESTAMPDIFF(YEAR, patients.birth_date, CURDATE()), patients.estimated_age) = ${Number(token)}`,
        );
        continue;
      }
      const titled = naturesTitled(token);
      const contains = `%${token.replace(/[\\%_]/g, "\\$&")}%`;
      filtered = filtered.where(
        sql<boolean>`(patients.first_name LIKE ${contains} OR patients.last_name LIKE ${contains}
          OR charts.nature_of_call LIKE ${contains} OR charts.incident_number LIKE ${contains}
          ${titled.length > 0 ? sql`OR charts.nature_of_call IN (${sql.join(titled)})` : sql``}
          ${token.length >= 3 ? sql`OR SOUNDEX(patients.first_name) = SOUNDEX(${token}) OR SOUNDEX(patients.last_name) = SOUNDEX(${token})` : sql``})`,
      );
    }
    return filtered;
  };

  return {
    searchCharts: async (search: ChartSearch) => {
      let page = applyFilters(baseQuery(), search);
      if (search.sort === "date-desc") page = page.orderBy("charts.encounter_date", "desc");
      else if (search.sort === "date-asc") page = page.orderBy("charts.encounter_date", "asc");
      else {
        const direction = search.sort === "name-asc" ? "asc" : "desc";
        page = page.orderBy("patients.last_name", direction).orderBy("patients.first_name", direction);
      }
      const [items, count] = await Promise.all([
        page.orderBy("charts.chart_id", "desc").limit(search.limit).offset(search.offset).execute(),
        applyFilters(
          db.selectFrom("charts").innerJoin("patients", "patients.patient_id", "charts.patient_id"),
          search,
        )
          .select(sql<number>`COUNT(*)`.as("total"))
          .executeTakeFirst(),
      ]);
      return { items, total: Number(count?.total ?? 0) };
    },

    listCharts: () =>
      baseQuery().orderBy("charts.encounter_date", "desc").execute(),

    getChartById: (id: number) =>
      baseQuery().where("charts.chart_id", "=", id).executeTakeFirst(),

    listChartsByPatientId: (patientId: number) =>
      baseQuery()
        .where("charts.patient_id", "=", patientId)
        .orderBy("charts.encounter_date", "desc")
        .execute(),

    insertSubmitted: (chart: NewChart, origin?: AuditOrigin) => insertSubmittedChart(db, chart, origin),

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