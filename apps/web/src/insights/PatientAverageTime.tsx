// Author(s): Sophia Koshy
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
// Purpose: Dashboard view for insights, specifically the average time a patient spends from check in to dispatch

import { useMemo } from "react";
import { Typography } from "@mui/material";
import { LineChart } from "@mui/x-charts/LineChart";
import type { ProviderTimeReport } from "./api";
import { ChartCard } from "./ChartCard";
import { fromLinePoints } from "./chartExport";
import type { Copy } from "./copy";

interface Props {
  data: ProviderTimeReport | undefined;
  loading: boolean;
  t: Copy;
  locale: string;
}

/** Line chart: average time from check-in to end of visit, per day (Clinic table). */
export function PatientAverageTime({ data, loading, t, locale }: Props) {
  const points = data?.chart.points ?? [];

  const exportData = useMemo(() => {
    if (!data) return null;
    const base = fromLinePoints(t.providerTime.title, data.chart.points, data.range);
    return { ...base, columns: [t.providerTime.dateHeader, t.providerTime.averageHeader, t.providerTime.visitsHeader] };
  }, [data, t]);

  return (
    <ChartCard
      title={t.providerTime.title}
      description={t.providerTime.description}
      exportData={exportData}
      loading={loading}
      isEmpty={!data || data.completedVisits === 0}
      t={t}
    >
      <LineChart
        height={320}
        xAxis={[{ scaleType: "point", data: points.map((p) => p.date) }]}
        // null values render as gaps, not zeros
        series={[{ data: points.map((p) => p.value), label: t.providerTime.averageHeader, connectNulls: false }]}
        margin={{ left: 40, right: 16, top: 16, bottom: 40 }}
      />
      {data && data.overallAverageMinutes !== null && (
        <Typography variant="body2" color="text.secondary">
          {t.providerTime.overall(new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(data.overallAverageMinutes))}
        </Typography>
      )}
    </ChartCard>
  );
}
