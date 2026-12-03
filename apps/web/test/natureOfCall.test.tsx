// Author(s): Sophia Koshy  
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
// Purpose: tests the chart gets the right data

// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import type { NatureOfCallReport } from "../src/insights/api";
import { copy } from "../src/insights/copy";
import { NatureOfCall } from "../src/insights/NatureOfCall";

// jsdom can't draw SVG charts, so replace the chart with a plain element that shows what it was given.
vi.mock("@mui/x-charts/BarChart", () => ({
  BarChart: (props: { xAxis: { data: string[] }[]; series: { data: number[] }[] }) => (
    <div data-testid="bar-chart">
      {props.xAxis[0].data.join("|")} / {props.series[0].data.join("|")}
    </div>
  ),
}));

afterEach(cleanup);

const range = { start: "2026-11-22T00:00:00.000Z", end: "2026-11-29T00:00:00.000Z" };

describe("NatureOfCall", () => {
  it("passes the backend labels and counts to the chart", () => {
    const data: NatureOfCallReport = { range, chart: { labels: ["Fall", "Burn"], values: [3, 1] }, total: 4 };

    render(<NatureOfCall data={data} loading={false} t={copy.en} locale="en" />);

    expect(screen.getByTestId("bar-chart")).toHaveTextContent("Fall|Burn / 3|1");
    expect(screen.getByText("4 calls total")).toBeInTheDocument();
  });

  it("translates the backend's Unspecified bucket", () => {
    const data: NatureOfCallReport = { range, chart: { labels: ["Unspecified"], values: [2] }, total: 2 };

    render(<NatureOfCall data={data} loading={false} t={copy.es} locale="es" />);

    expect(screen.getByTestId("bar-chart")).toHaveTextContent("Sin especificar");
  });

  it("shows the empty message when there are no calls", () => {
    const data: NatureOfCallReport = { range, chart: { labels: [], values: [] }, total: 0 };

    render(<NatureOfCall data={data} loading={false} t={copy.en} locale="en" />);

    expect(screen.getByText("No data for this date range.")).toBeInTheDocument();
    expect(screen.queryByTestId("bar-chart")).not.toBeInTheDocument();
  });
});