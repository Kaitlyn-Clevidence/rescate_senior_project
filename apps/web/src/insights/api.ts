// Author(s): Sophia Koshy
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
// Purpose: the dashboard page's connection to the API

/**
 * api.ts
 * The dashboard's only connection to the backend. Components never call fetch.
 *
 * Expects an endpoint that wraps ReportService.getDashboard():
 *   GET {API_BASE}/dashboard?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
 * Both params are optional; the backend defaults to the last 7 days.
 */

// ---------------------------------------------------------------------------
// Response types (mirror ReportService.ts)
// ---------------------------------------------------------------------------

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
  chart: BarChartData;
  total: number;
}

export interface AmbulanceTimesReport {
  range: AppliedRange;
  chart: BarChartData;
  sampleSizes: Record<string, number>;
  totalRuns: number;
}

export interface LinePoint {
  date: string; // YYYY-MM-DD
  value: number | null;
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

// ---------------------------------------------------------------------------
// Request / errors
// ---------------------------------------------------------------------------

/** Dates as YYYY-MM-DD. Leave both out to get the backend default (last 7 days). */
export interface DateRangeParams {
  startDate?: string;
  endDate?: string;
}

export type ApiErrorKind = "invalid-range" | "network" | "server";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;

  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
  }
}

/** Change if the backend is mounted somewhere else. */
export const API_BASE = "/api/reports";

// ---------------------------------------------------------------------------
// Calls
// ---------------------------------------------------------------------------

export async function getDashboard(
  params: DateRangeParams = {},
  signal?: AbortSignal,
): Promise<DashboardReport> {
  const query = new URLSearchParams();
  if (params.startDate) query.set("startDate", params.startDate);
  if (params.endDate) query.set("endDate", params.endDate);
  const qs = query.toString();

  let response: Response;
  try {
    response = await fetch(`${API_BASE}/dashboard${qs ? `?${qs}` : ""}`, {
      headers: { Accept: "application/json" },
      signal,
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err; // caller cancelled; not a failure
    throw new ApiError("network", "Network error");
  }

  if (!response.ok) {
    const message = await readErrorMessage(response);
    // The backend's InvalidDateRangeError should be returned as HTTP 400.
    throw new ApiError(response.status === 400 ? "invalid-range" : "server", message, response.status);
  }

  return (await response.json()) as DashboardReport;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string; error?: string };
    return body.message ?? body.error ?? response.statusText;
  } catch {
    return response.statusText;
  }
}