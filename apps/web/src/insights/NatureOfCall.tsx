// Author(s): Sophia Koshy
// Start date: 2026-11-30
// Last updated: 2026-12-6
// P5: MVP
// Purpose: Dashboard view for insights, specifically the display for nature of call counts

import { useEffect, useMemo, useState } from "react";
import { Typography } from "@mui/material";
import { BarChart } from "@mui/x-charts/BarChart";
import type { NatureOfCallReport } from "./api";
import { api as formApi } from "../chartForm/api";
import type { Nature } from "../chartForm/types";
import { ChartCard } from "./ChartCard";
import type { Copy } from "./copy";

interface Props {
  data: NatureOfCallReport | undefined;
  loading: boolean;
  t: Copy;
  locale: string;
}

export function NatureOfCall({ data, loading, t, locale }: Props) {
  // charts store the nature as a code (bp_check); show its title in the chosen language.
  // If the list cannot be loaded, or the value is an older free-text label, it is shown as is.
  const [natures, setNatures] = useState<Nature[]>([]);
  useEffect(() => {
    let cancelled = false;
    formApi.natures().then(
      (list) => { if (!cancelled) setNatures(list); },
      () => { /* the stored value is shown instead */ },
    );
    return () => { cancelled = true; };
  }, []);

  const labels = useMemo(
    () =>
      (data?.chart.labels ?? []).map((l) => {
        if (l === "Unspecified") return t.natureOfCall.unspecified;
        const nature = natures.find((n) => n.code === l);
        return nature ? (locale === "es" ? nature.label_es : nature.label_en) : l;
      }),
    [data, t, natures, locale],
  );
  const values = data?.chart.values ?? [];

  return (
    <ChartCard
      title={t.natureOfCall.title}
      description={t.natureOfCall.description}
      loading={loading}
      isEmpty={!data || data.total === 0}
      t={t}
    >
      <BarChart
        height={320}
        xAxis={[{ scaleType: "band", data: labels, tickLabelStyle: { angle: -35, textAnchor: "end", fontSize: 11 }, tickLabelInterval: () => true }]}
        series={[{ data: values, label: t.natureOfCall.countHeader }]}
        margin={{ left: 40, right: 16, top: 16, bottom: 110 }}
      />
      {data && (
        <Typography variant="body2" color="text.secondary">
          {t.natureOfCall.total(new Intl.NumberFormat(locale).format(data.total))}
        </Typography>
      )}
    </ChartCard>
  );
}