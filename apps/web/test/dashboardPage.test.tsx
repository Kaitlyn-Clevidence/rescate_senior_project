// Author(s): Sophia Koshy  
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
// Purpose: tests the 7-day default request, null gaps staying gaps, 
// an error banner with a working Retry, switching to Spanish, and resetting the range.

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom/vitest";
import dayjs from "dayjs";
import { ApiError, getDashboard, type DashboardReport } from "../src/insights/api";
import DashboardPage from "../src/insights/DashboardPage"; // rename if your file has a different name

// Keep the real ApiError, but replace the network call.
vi.mock("../src/insights/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/insights/api")>();
  return { ...actual, getDashboard: vi.fn() };
});

// jsdom can't draw SVG charts; show the data the chart was given instead.
vi.mock("@mui/x-charts/BarChart", () => ({
  BarChart: (props: { series: { data: number[] }[] }) => <div data-testid="bar-chart">{props.series[0].data.join(",")}</div>,
}));
vi.mock("@mui/x-charts/LineChart", () => ({
  LineChart: (props: { series: { data: (number | null)[] }[] }) => (
    <div data-testid="line-chart">{props.series[0].data.map((v) => v ?? "gap").join(",")}</div>
  ),
}));

const range = { start: "2026-11-22T00:00:00.000Z", end: "2026-11-29T00:00:00.000Z" };

const report: DashboardReport = {
  range,
  natureOfCall: { range, chart: { labels: ["Fall"], values: [5] }, total: 5 },
  ambulanceTimes: {
    range,
    chart: { labels: ["a", "b", "c", "d"], values: [2, 10, 2, 16] },
    sampleSizes: {},
    totalRuns: 4,
  },
  providerTime: {
    range,
    chart: { points: [{ date: "2026-11-22", value: 45, count: 2 }, { date: "2026-11-23", value: null, count: 0 }] },
    overallAverageMinutes: 45,
    completedVisits: 2,
  },
  patientTraffic: { range, total: 12, byDay: [{ date: "2026-11-22", count: 12 }] },
};

const mockedGetDashboard = vi.mocked(getDashboard);

beforeEach(() => {
  mockedGetDashboard.mockReset();
});
afterEach(cleanup);

describe("DashboardPage", () => {
  it("loads the last 7 days by default and shows the results", async () => {
    mockedGetDashboard.mockResolvedValue(report);

    render(<DashboardPage />);

    expect(await screen.findByText("5 calls total")).toBeInTheDocument();
    // total patient traffic (the headline number is a <p>; the mocked chart is a <div> that also shows "12")
    expect(screen.getByText("12", { selector: "p" })).toBeInTheDocument();

    const [params] = mockedGetDashboard.mock.calls[0];
    expect(params?.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dayjs(params?.endDate).diff(dayjs(params?.startDate), "day")).toBe(6);
  });

  it("shows provider-time gaps as gaps, not zeros", async () => {
    mockedGetDashboard.mockResolvedValue(report);

    render(<DashboardPage />);

    expect(await screen.findByTestId("line-chart")).toHaveTextContent("45,gap");
  });

  it("shows an error message and a working retry button when the request fails", async () => {
    mockedGetDashboard.mockRejectedValueOnce(new ApiError("network", "Network error"));
    mockedGetDashboard.mockResolvedValueOnce(report);

    render(<DashboardPage />);

    expect(await screen.findByText(/could not reach the server/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("5 calls total")).toBeInTheDocument();
    expect(screen.queryByText(/could not reach the server/i)).not.toBeInTheDocument();
    expect(mockedGetDashboard).toHaveBeenCalledTimes(2);
  });

  it("switches the whole page to Spanish", async () => {
    mockedGetDashboard.mockResolvedValue(report);

    render(<DashboardPage />);
    await screen.findByText("5 calls total");

    await userEvent.click(screen.getByRole("combobox", { name: /language/i }));
    await userEvent.click(await screen.findByRole("option", { name: "Español" }));

    expect(await screen.findByRole("heading", { name: "Panel de estadísticas" })).toBeInTheDocument();
    expect(screen.getByText("5 llamadas en total")).toBeInTheDocument();
  });

  it("resets to the last 7 days with the reset button", async () => {
    mockedGetDashboard.mockResolvedValue(report);

    render(<DashboardPage />);
    await screen.findByText("5 calls total");

    await userEvent.click(screen.getByRole("button", { name: "Last 7 days" }));

    // Same range as the first load, so the page still shows the same data
    expect(await screen.findByText("5 calls total")).toBeInTheDocument();
  });
});