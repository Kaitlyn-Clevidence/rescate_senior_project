// Author(s): Sophia Koshy
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
// Purpose: Dashboard view for insights, specifically how many patients the clinic and ambulance have seen in a given time frame

import { useMemo } from "react";
import { Typography } from "@mui/material";
import { BarChart } from "@mui/x-charts/BarChart";
import type { PatientTrafficReport } from "./api";
import { ChartCard } from "./ChartCard";
import type { ChartExportData } from "./chartExport";
import type { Copy } from "./copy";

interface Props {
  data: PatientTrafficReport | undefined;
  loading: boolean;
  t: Copy;
  locale: string;
}

/** Headline total of patients checked in, plus a per-day breakdown (Clinic table). */
export function TotalTraffic({ data, loading, t, locale }: Props) {
  const byDay = data?.byDay ?? [];

  const exportData = useMemo<ChartExportData | null>(
    () =>
      data
        ? {
            title: t.traffic.title,
            range: data.range,
            columns: [t.traffic.dayHeader, t.traffic.countHeader],
            rows: data.byDay.map((d) => [d.date, d.count]),
          }
        : null,
    [data, t],
  );

  return (
    <ChartCard
      title={t.traffic.title}
      description={t.traffic.description}
      exportData={exportData}
      loading={loading}
      isEmpty={!data || data.total === 0}
      t={t}
    >
      <Typography variant="overline" color="text.secondary">
        {t.traffic.total}
      </Typography>
      <Typography variant="h3" component="p" sx={{ mb: 1 }}>
        {new Intl.NumberFormat(locale).format(data?.total ?? 0)}
      </Typography>
      <BarChart
        height={200}
        xAxis={[{ scaleType: "band", data: byDay.map((d) => d.date) }]}
        series={[{ data: byDay.map((d) => d.count), label: t.traffic.countHeader }]}
        margin={{ left: 40, right: 16, top: 8, bottom: 40 }}
      />
    </ChartCard>
  );
}