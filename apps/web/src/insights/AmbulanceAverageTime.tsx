// Author(s): Sophia Koshy
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
// Purpose: Dashboard view for insights, specifically Average time for ambulance to respond to a call

import { useMemo } from "react";
import { Typography } from "@mui/material";
import { BarChart } from "@mui/x-charts/BarChart";
import type { AmbulanceTimesReport } from "./api";
import { ChartCard } from "./ChartCard";
import { fromBarChart } from "./chartExport";
import type { Copy } from "./copy";

interface Props {
  data: AmbulanceTimesReport | undefined;
  loading: boolean;
  t: Copy;
  locale: string;
}

/** Bar chart: average minutes for each phase of an ambulance call (Ambulance table). */
export function AmbulanceAverageTime({ data, loading, t, locale }: Props) {
  // The backend returns English phase names in a fixed order; translate by position.
  const labels = t.ambulance.phases as string[];
  const values = data?.chart.values ?? [];

  const exportData = useMemo(
    () =>
      data
        ? fromBarChart(t.ambulance.title, { labels, values }, t.ambulance.phaseHeader, t.ambulance.minutesHeader, data.range)
        : null,
    [data, labels, values, t],
  );

  return (
    <ChartCard
      title={t.ambulance.title}
      description={t.ambulance.description}
      exportData={exportData}
      loading={loading}
      isEmpty={!data || data.totalRuns === 0}
      t={t}
    >
      <BarChart
        height={320}
        xAxis={[{ scaleType: "band", data: labels }]}
        series={[{ data: values, label: t.ambulance.minutesHeader }]}
        margin={{ left: 40, right: 16, top: 16, bottom: 40 }}
      />
      {data && (
        <Typography variant="body2" color="text.secondary">
          {t.ambulance.runs(new Intl.NumberFormat(locale).format(data.totalRuns))}
        </Typography>
      )}
    </ChartCard>
  );
}