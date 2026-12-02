// Author(s): Sophia Koshy 
// Start date: 2026-11-16
// Last updated: 2026-11-26
// P5: MVP 
// Purpose: summary, trend, exportCsv (2nd sem), exportPdf (2nd sem)

// dashboard - 
// *nature of call count (bar chart or pie chart) 
// *ambulance average times (bar chart)
// *average time (time patients spend from check-in to end (discharged, admitted, or transferred)) (line chart to generalize)
// *traffic (line chart) (ALL FOR RN)
        //able to switch b/w all, ambulance, and clinic (SECOND SEMESTER)
// gender 
// age ??
// interventions 


// ALL WILL BE DATE RANGE FILTERED 
// Default will be day of OR *last 7 days*

// CLINIC
//     intake_time DATETIME,
//     discharge_time DATETIME,
//     reason_for_visit TEXT, ?? no ??

// AMBULANCE
//     dispatch_at DATETIME,
//     enroute_at DATETIME,
//     arrive_scene_at DATETIME,
//     patient_contact_at DATETIME,
//     depart_scene_at DATETIME,

// CHART
//     chart_id INT UNSIGNED AUTO_INCREMENT,
//     nature_of_call VARCHAR(50) NOT NULL, 
//     encounter_date DATETIME NOT NULL,

// DATETIME - format: YYYY-MM-DD HH:MI:SS


// export interface DateRange {
//   from: Date; // inclusive
//   to: Date; // exclusive
// }

// export interface ChartNatureOfCallRecord {
//   natureOfCall: string | null;
// }

// export interface ChartRepository {
//   findNatureOfCallByDateRange(range: DateRange): Promise<ChartNatureOfCallRecord[]>;
// }

// export interface AmbulanceRunRecord {
//   dispatchedAt: Date | null; 
//   enrouteAt: Date | null; 
//   arriveSceneAt: Date | null; 
//   patientContactAt: Date | null;
//   departSceneAt: Date | null; 
// }

// export interface AmbulanceRepository {
//   findRunsByDateRange(range: DateRange): Promise<AmbulanceRunRecord[]>;
// }

// export interface ClinicVisitRecord {
//   intakeTime: Date; 
//   dischargeTime: Date | null;
//   reasonForVisit: string | null; 
// }

// export interface ClinicRepository {
//   findVisitsByIntakeRange(range: DateRange): Promise<ClinicVisitRecord[]>;
// }

// export interface ReportFilters {
//   startDate?: string | Date;
//   endDate?: string | Date;
// }

// export interface AppliedRange {
//   start: string;
//   end: string; 
// }

// export interface BarChartData {
//   labels: string[];
//   values: number[];
// }

// export interface NatureOfCallReport {
//   range: AppliedRange;
//   chart: BarChartData; // sorted by count, descending
//   total: number;
// }

// export interface AmbulanceTimesReport {
//   range: AppliedRange;
//   chart: BarChartData;
//   sampleSizes: Record<string, number>;
//   totalRuns: number;
// }

// export interface LinePoint {
//   date: string; // DATETIME - format: YYYY-MM-DD HH:MI:SS
//   value: number | null; // average minutes, null when no completed visits that day
//   count: number;
// }

// export interface ProviderTimeReport {
//   range: AppliedRange;
//   chart: { points: LinePoint[] };
//   overallAverageMinutes: number | null;
//   completedVisits: number;
// }

// export interface PatientTrafficReport {
//   range: AppliedRange;
//   total: number;
//   byDay: { date: string; count: number }[];
// }

// export interface DashboardReport {
//   range: AppliedRange;
//   natureOfCall: NatureOfCallReport;
//   ambulanceTimes: AmbulanceTimesReport;
//   providerTime: ProviderTimeReport;
//   patientTraffic: PatientTrafficReport;
// }

// export class InvalidDateRangeError extends Error {
//   constructor(message: string) {
//     super(message);
//     this.name = "InvalidDateRangeError";
//   }
// }

// // SERVICE
// const DEFAULT_RANGE_DAYS = 7;
// const MAX_RANGE_DAYS = 366;
// const MS_PER_MINUTE = 60_000;
// const MS_PER_DAY = 86_400_000;

// export class ReportService {
//   constructor(
//     private readonly chartRepository: ChartRepository,
//     private readonly ambulanceRepository: AmbulanceRepository,
//     private readonly clinicRepository: ClinicRepository,
//     private readonly now: () => Date = () => new Date(),
//   ) {}

//   // Dashboard only needs one call.
//   async getDashboard(filters: ReportFilters = {}): Promise<DashboardReport> {
//     const range = this.resolveRange(filters);
//     const [natureOfCall, ambulanceTimes, providerTime, patientTraffic] = await Promise.all([
//       this.buildNatureOfCall(range),
//       this.buildAmbulanceTimes(range),
//       this.buildProviderTime(range),
//       this.buildPatientTraffic(range),
//     ]);
//     return { range: this.describe(range), natureOfCall, ambulanceTimes, providerTime, patientTraffic };
//   }

//   async getNatureOfCallCounts(filters: ReportFilters = {}): Promise<NatureOfCallReport> {
//     return this.buildNatureOfCall(this.resolveRange(filters));
//   }

//   async getAmbulanceAverageTimes(filters: ReportFilters = {}): Promise<AmbulanceTimesReport> {
//     return this.buildAmbulanceTimes(this.resolveRange(filters));
//   }

//   async getAverageProviderTime(filters: ReportFilters = {}): Promise<ProviderTimeReport> {
//     return this.buildProviderTime(this.resolveRange(filters));
//   }

//   async getPatientTraffic(filters: ReportFilters = {}): Promise<PatientTrafficReport> {
//     return this.buildPatientTraffic(this.resolveRange(filters));
//   }

//   //REPORT BUILDER
//   private async buildNatureOfCall(range: DateRange): Promise<NatureOfCallReport> {
//     const records = await this.chartRepository.findNatureOfCallByDateRange(range);

//     const counts = new Map<string, number>();
//     for (const r of records) {
//       const label = r.natureOfCall?.trim() || "Unspecified";
//       counts.set(label, (counts.get(label) ?? 0) + 1);
//     }

//     const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
//     return {
//       range: this.describe(range),
//       chart: { labels: sorted.map(([l]) => l), values: sorted.map(([, v]) => v) },
//       total: records.length,
//     };
//   }

//   private async buildAmbulanceTimes(range: DateRange): Promise<AmbulanceTimesReport> {
//     const runs = await this.ambulanceRepository.findRunsByDateRange(range);

//     const phases: { label: string; from: (r: AmbulanceRunRecord) => Date | null; to: (r: AmbulanceRunRecord) => Date | null }[] = [
//       { label: "Dispatched to Enroute", from: (r) => r.dispatchedAt, to: (r) => r.enrouteAt },
//       { label: "Enroute to Arrive", from: (r) => r.enrouteAt, to: (r) => r.arriveSceneAt },
//       { label: "Arrive to Patient Contact", from: (r) => r.arriveSceneAt, to: (r) => r.patientContactAt },
//       { label: "Patient Contact to Depart", from: (r) => r.patientContactAt, to: (r) => r.departSceneAt },
//     ];

//     const labels: string[] = [];
//     const values: number[] = [];
//     const sampleSizes: Record<string, number> = {};

//     for (const phase of phases) {
//       const minutes: number[] = [];
//       for (const run of runs) {
//         const m = minutesBetween(phase.from(run), phase.to(run));
//         if (m !== null) minutes.push(m);
//       }
//       labels.push(phase.label);
//       values.push(minutes.length ? round1(average(minutes)) : 0);
//       sampleSizes[phase.label] = minutes.length;
//     }

//     return { range: this.describe(range), chart: { labels, values }, sampleSizes, totalRuns: runs.length };
//   }

//   private async buildProviderTime(range: DateRange): Promise<ProviderTimeReport> {
//     const visits = await this.clinicRepository.findVisitsByIntakeRange(range);

//     const byDay = new Map<string, number[]>();
//     const all: number[] = [];
//     for (const v of visits) {
//       const m = minutesBetween(v.intakeTime, v.dischargeTime);
//       if (m === null) continue;
//       const key = dayKey(v.intakeTime);
//       const bucket = byDay.get(key);
//       if (bucket) bucket.push(m);
//       else byDay.set(key, [m]);
//       all.push(m);
//     }

//     const points: LinePoint[] = enumerateDays(range).map((date) => {
//       const bucket = byDay.get(date) ?? [];
//       return { date, value: bucket.length ? round1(average(bucket)) : null, count: bucket.length };
//     });

//     return {
//       range: this.describe(range),
//       chart: { points },
//       overallAverageMinutes: all.length ? round1(average(all)) : null,
//       completedVisits: all.length,
//     };
//   }

//   private async buildPatientTraffic(range: DateRange): Promise<PatientTrafficReport> {
//     const visits = await this.clinicRepository.findVisitsByIntakeRange(range);

//     const counts = new Map<string, number>();
//     for (const v of visits) {
//       const key = dayKey(v.intakeTime);
//       counts.set(key, (counts.get(key) ?? 0) + 1);
//     }

//     return {
//       range: this.describe(range),
//       total: visits.length,
//       byDay: enumerateDays(range).map((date) => ({ date, count: counts.get(date) ?? 0 })),
//     };
//   }

//   // Defaults to the last 7 days
//   private resolveRange(filters: ReportFilters): DateRange {
//     const today = startOfUtcDay(this.now());

//     const endInclusiveDay = filters.endDate ? this.parse(filters.endDate, "endDate") : today;
//     const to = new Date(startOfUtcDay(endInclusiveDay).getTime() + MS_PER_DAY);

//     const from = filters.startDate
//       ? startOfUtcDay(this.parse(filters.startDate, "startDate"))
//       : new Date(to.getTime() - DEFAULT_RANGE_DAYS * MS_PER_DAY);

//     if (from.getTime() >= to.getTime()) {
//       throw new InvalidDateRangeError("startDate must be on or before endDate.");
//     }
//     if ((to.getTime() - from.getTime()) / MS_PER_DAY > MAX_RANGE_DAYS) {
//       throw new InvalidDateRangeError(`Date range cannot exceed ${MAX_RANGE_DAYS} days.`);
//     }
//     return { from, to };
//   }

//   private parse(value: string | Date, field: string): Date {
//     const d = value instanceof Date ? value : new Date(value);
//     if (Number.isNaN(d.getTime())) {
//       throw new InvalidDateRangeError(`${field} is not a valid date.`);
//     }
//     return d;
//   }

//   private describe(range: DateRange): AppliedRange {
//     return { start: range.from.toISOString(), end: range.to.toISOString() };
//   }
// }

// export interface ReportServiceDeps {
//   chartRepository: ChartRepository;
//   ambulanceRepository: AmbulanceRepository;
//   clinicRepository: ClinicRepository;
//   now?: () => Date;
// }

// export function createReportService(deps: ReportServiceDeps): ReportService {
//   return new ReportService(deps.chartRepository, deps.ambulanceRepository, deps.clinicRepository, deps.now);
// }

// //HELPER FUNCTIONS
// function startOfUtcDay(d: Date): Date {
//   return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
// }

// function dayKey(d: Date): string {
//   return d.toISOString().slice(0, 10);
// }

// function enumerateDays(range: DateRange): string[] {
//   const days: string[] = [];
//   for (let t = range.from.getTime(); t < range.to.getTime(); t += MS_PER_DAY) {
//     days.push(dayKey(new Date(t)));
//   }
//   return days;
// }

// // Minutes from `a` to `b`; null if either is missing or the order is invalid.
// function minutesBetween(a: Date | null, b: Date | null): number | null {
//   if (!a || !b) return null;
//   const diff = b.getTime() - a.getTime();
//   return diff >= 0 ? diff / MS_PER_MINUTE : null;
// }

// function average(nums: number[]): number {
//   return nums.reduce((s, n) => s + n, 0) / nums.length;
// }

// function round1(n: number): number {
//   return Math.round(n * 10) / 10;
// }

/**
 * ReportService.ts
 *
 * Backend for the statistics dashboard. All data access goes through
 * repositories; this service never touches the database directly.
 *
 * Every report accepts an optional date range and defaults to the last 7 days
 * (today plus the 6 previous days).
 *
 * Date handling: all day boundaries are UTC. Ranges passed to repositories are
 * half-open: [from, to) — `from` inclusive, `to` exclusive.
 */

// ---------------------------------------------------------------------------
// Repository contracts (read side used by reporting)
// ---------------------------------------------------------------------------

export interface DateRange {
  from: Date; // inclusive
  to: Date; // exclusive
}

/** Lightweight projection so we don't load whole charts + subclasses to count. */
export interface ChartNatureOfCallRecord {
  natureOfCall: string | null;
}

export interface AmbulanceRunRecord {
  dispatchedAt: Date | null; // optional: only used if the column exists
  enrouteAt: Date | null; // enroute_at
  arriveSceneAt: Date | null; // arrive_scene_at
  patientContactAt: Date | null; // patient_contact_at
  departSceneAt: Date | null; // depart_scene_at
}

export interface ClinicVisitRecord {
  intakeTime: Date; // intake_time
  dischargeTime: Date | null; // discharge_time (discharged, admitted or transferred)
  reasonForVisit: string | null; // reason_for_visit
}

/**
 * The only data source for reporting is ChartRepository. It already saves
 * charts and loads the correct subclass with no update or delete; reporting
 * adds these three read-only queries, so the repository stays append-only.
 * (The ambulance and clinic rows are subclass rows of a chart, so they are
 * read through the chart repository too.)
 */
export interface ChartReportRepository {
  /** nature_of_call of every chart whose encounter_date is in the range. */
  findNatureOfCallByDateRange(range: DateRange): Promise<ChartNatureOfCallRecord[]>;
  /** Ambulance timelines of charts whose encounter_date is in the range. */
  findAmbulanceRunsByDateRange(range: DateRange): Promise<AmbulanceRunRecord[]>;
  /** Clinic visits whose intake_time is in the range. */
  findClinicVisitsByDateRange(range: DateRange): Promise<ClinicVisitRecord[]>;
}

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface ReportFilters {
  /** ISO date/datetime string or Date. Inclusive. */
  startDate?: string | Date;
  /** ISO date/datetime string or Date. Inclusive (whole day when date-only). */
  endDate?: string | Date;
}

export interface AppliedRange {
  start: string; // ISO
  end: string; // ISO, exclusive upper bound
}

export interface BarChartData {
  labels: string[];
  values: number[];
}

export interface NatureOfCallReport {
  range: AppliedRange;
  chart: BarChartData; // sorted by count, descending
  total: number;
}

export interface AmbulanceTimesReport {
  range: AppliedRange;
  /** Average minutes for each phase of a call. */
  chart: BarChartData;
  sampleSizes: Record<string, number>;
  totalRuns: number;
}

export interface LinePoint {
  date: string; // YYYY-MM-DD
  value: number | null; // average minutes, null when no completed visits that day
  count: number;
}

export interface ProviderTimeReport {
  range: AppliedRange;
  chart: { points: LinePoint[] };
  overallAverageMinutes: number | null;
  completedVisits: number;
}

export interface PatientTrafficReport {
  range: AppliedRange;
  total: number;
  byDay: { date: string; count: number }[];
}

export interface DashboardReport {
  range: AppliedRange;
  natureOfCall: NatureOfCallReport;
  ambulanceTimes: AmbulanceTimesReport;
  providerTime: ProviderTimeReport;
  patientTraffic: PatientTrafficReport;
}

export class InvalidDateRangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidDateRangeError";
  }
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

const DEFAULT_RANGE_DAYS = 7;
const MAX_RANGE_DAYS = 366;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

export class ReportService {
  private readonly chartRepository: ChartReportRepository;
  private readonly now: () => Date;

  constructor(
    chartRepository: ChartReportRepository,
    /** Injectable for testing. */
    now: () => Date = () => new Date(),
  ) {
    this.chartRepository = chartRepository;
    this.now = now;
  }

  /** Everything the dashboard needs in one call. */
  async getDashboard(filters: ReportFilters = {}): Promise<DashboardReport> {
    const range = this.resolveRange(filters);
    const [natureOfCall, ambulanceTimes, providerTime, patientTraffic] = await Promise.all([
      this.buildNatureOfCall(range),
      this.buildAmbulanceTimes(range),
      this.buildProviderTime(range),
      this.buildPatientTraffic(range),
    ]);
    return { range: this.describe(range), natureOfCall, ambulanceTimes, providerTime, patientTraffic };
  }

  /** Bar chart: number of calls per nature of call (Chart table only). */
  async getNatureOfCallCounts(filters: ReportFilters = {}): Promise<NatureOfCallReport> {
    return this.buildNatureOfCall(this.resolveRange(filters));
  }

  /** Bar chart: average minutes for each phase of an ambulance call. */
  async getAmbulanceAverageTimes(filters: ReportFilters = {}): Promise<AmbulanceTimesReport> {
    return this.buildAmbulanceTimes(this.resolveRange(filters));
  }

  /** Line chart: average minutes from check-in to end of visit, per day. */
  async getAverageProviderTime(filters: ReportFilters = {}): Promise<ProviderTimeReport> {
    return this.buildProviderTime(this.resolveRange(filters));
  }

  /** Total patient traffic (clinic intakes) with a per-day breakdown. */
  async getPatientTraffic(filters: ReportFilters = {}): Promise<PatientTrafficReport> {
    return this.buildPatientTraffic(this.resolveRange(filters));
  }

  // -------------------------------------------------------------------------
  // Report builders
  // -------------------------------------------------------------------------

  private async buildNatureOfCall(range: DateRange): Promise<NatureOfCallReport> {
    const records = await this.chartRepository.findNatureOfCallByDateRange(range);

    const counts = new Map<string, number>();
    for (const r of records) {
      const label = r.natureOfCall?.trim() || "Unspecified";
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }

    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    return {
      range: this.describe(range),
      chart: { labels: sorted.map(([l]) => l), values: sorted.map(([, v]) => v) },
      total: records.length,
    };
  }

  private async buildAmbulanceTimes(range: DateRange): Promise<AmbulanceTimesReport> {
    const runs = await this.chartRepository.findAmbulanceRunsByDateRange(range);

    // Each phase is the gap between two consecutive timestamps of a call.
    const phases: { label: string; from: (r: AmbulanceRunRecord) => Date | null; to: (r: AmbulanceRunRecord) => Date | null }[] = [
      { label: "Dispatched to Enroute", from: (r) => r.dispatchedAt, to: (r) => r.enrouteAt },
      { label: "Enroute to Arrive", from: (r) => r.enrouteAt, to: (r) => r.arriveSceneAt },
      { label: "Arrive to Patient Contact", from: (r) => r.arriveSceneAt, to: (r) => r.patientContactAt },
      { label: "Patient Contact to Depart", from: (r) => r.patientContactAt, to: (r) => r.departSceneAt },
    ];

    const labels: string[] = [];
    const values: number[] = [];
    const sampleSizes: Record<string, number> = {};

    for (const phase of phases) {
      const minutes: number[] = [];
      for (const run of runs) {
        const m = minutesBetween(phase.from(run), phase.to(run));
        if (m !== null) minutes.push(m);
      }
      labels.push(phase.label);
      values.push(minutes.length ? round1(average(minutes)) : 0);
      sampleSizes[phase.label] = minutes.length;
    }

    return { range: this.describe(range), chart: { labels, values }, sampleSizes, totalRuns: runs.length };
  }

  private async buildProviderTime(range: DateRange): Promise<ProviderTimeReport> {
    const visits = await this.chartRepository.findClinicVisitsByDateRange(range);

    // Bucket by the day of intake; only completed visits have a duration.
    const byDay = new Map<string, number[]>();
    const all: number[] = [];
    for (const v of visits) {
      const m = minutesBetween(v.intakeTime, v.dischargeTime);
      if (m === null) continue;
      const key = dayKey(v.intakeTime);
      const bucket = byDay.get(key);
      if (bucket) bucket.push(m);
      else byDay.set(key, [m]);
      all.push(m);
    }

    const points: LinePoint[] = enumerateDays(range).map((date) => {
      const bucket = byDay.get(date) ?? [];
      return { date, value: bucket.length ? round1(average(bucket)) : null, count: bucket.length };
    });

    return {
      range: this.describe(range),
      chart: { points },
      overallAverageMinutes: all.length ? round1(average(all)) : null,
      completedVisits: all.length,
    };
  }

  private async buildPatientTraffic(range: DateRange): Promise<PatientTrafficReport> {
    const visits = await this.chartRepository.findClinicVisitsByDateRange(range);

    const counts = new Map<string, number>();
    for (const v of visits) {
      const key = dayKey(v.intakeTime);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    return {
      range: this.describe(range),
      total: visits.length,
      byDay: enumerateDays(range).map((date) => ({ date, count: counts.get(date) ?? 0 })),
    };
  }

  // -------------------------------------------------------------------------
  // Date range handling
  // -------------------------------------------------------------------------

  /** Defaults to the last 7 days (today inclusive) when no filters are given. */
  private resolveRange(filters: ReportFilters): DateRange {
    const today = startOfUtcDay(this.now());

    const endInclusiveDay = filters.endDate ? this.parse(filters.endDate, "endDate") : today;
    const to = new Date(startOfUtcDay(endInclusiveDay).getTime() + MS_PER_DAY);

    const from = filters.startDate
      ? startOfUtcDay(this.parse(filters.startDate, "startDate"))
      : new Date(to.getTime() - DEFAULT_RANGE_DAYS * MS_PER_DAY);

    if (from.getTime() >= to.getTime()) {
      throw new InvalidDateRangeError("startDate must be on or before endDate.");
    }
    if ((to.getTime() - from.getTime()) / MS_PER_DAY > MAX_RANGE_DAYS) {
      throw new InvalidDateRangeError(`Date range cannot exceed ${MAX_RANGE_DAYS} days.`);
    }
    return { from, to };
  }

  private parse(value: string | Date, field: string): Date {
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) {
      throw new InvalidDateRangeError(`${field} is not a valid date.`);
    }
    return d;
  }

  private describe(range: DateRange): AppliedRange {
    return { start: range.from.toISOString(), end: range.to.toISOString() };
  }
}

// ---------------------------------------------------------------------------
// Factory (same style as createChartRepository)
// ---------------------------------------------------------------------------

export interface ReportServiceDeps {
  chartRepository: ChartReportRepository;
  /** Optional clock, so tests can fix "today". */
  now?: () => Date;
}

export function createReportService(deps: ReportServiceDeps): ReportService {
  return new ReportService(deps.chartRepository, deps.now);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function enumerateDays(range: DateRange): string[] {
  const days: string[] = [];
  for (let t = range.from.getTime(); t < range.to.getTime(); t += MS_PER_DAY) {
    days.push(dayKey(new Date(t)));
  }
  return days;
}

/** Minutes from `a` to `b`; null if either is missing or the order is invalid. */
function minutesBetween(a: Date | null, b: Date | null): number | null {
  if (!a || !b) return null;
  const diff = b.getTime() - a.getTime();
  return diff >= 0 ? diff / MS_PER_MINUTE : null;
}

function average(nums: number[]): number {
  return nums.reduce((s, n) => s + n, 0) / nums.length;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}