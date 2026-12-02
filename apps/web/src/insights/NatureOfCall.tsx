// Author(s): Sophia Koshy
// Start date: 2026-11-30
// Last updated: 2026-12-1
// P5: MVP
// Purpose: Dashboard view for insights, specifically the display for nature of call counts

// import { useMemo } from "react";
// import { Typography } from "@mui/material";
// import { BarChart } from "@mui/x-charts/BarChart";
// import type { NatureOfCallReport } from "./api";
// import { ChartCard } from "./ChartCard";
// import { fromBarChart } from "./chartExport";
// import type { Copy } from "./copy";

// interface Props {
//   data: NatureOfCallReport | undefined;
//   loading: boolean;
//   t: Copy;
//   /** BCP-47 tag used for number formatting. */
//   locale: string;
// }

// /** Bar chart: call counts per nature of call (Chart table). */
// export function NatureOfCall({ data, loading, t, locale }: Props) {
//   // The backend labels blank values "Unspecified"; show the translated text instead.
//   const labels = useMemo(
//     () => (data?.chart.labels ?? []).map((l) => (l === "Unspecified" ? t.natureOfCall.unspecified : l)),
//     [data, t],
//   );
//   const values = data?.chart.values ?? [];

//   const exportData = useMemo(
//     () =>
//       data
//         ? fromBarChart(
//             t.natureOfCall.title,
//             { labels, values },
//             t.natureOfCall.labelHeader,
//             t.natureOfCall.countHeader,
//             data.range,
//           )
//         : null,
//     [data, labels, values, t],
//   );

//   return (
//     <ChartCard
//       title={t.natureOfCall.title}
//       description={t.natureOfCall.description}
//       exportData={exportData}
//       loading={loading}
//       isEmpty={!data || data.total === 0}
//       t={t}
//     >
//       <BarChart
//         height={320}
//         xAxis={[{ scaleType: "band", data: labels }]}
//         series={[{ data: values, label: t.natureOfCall.countHeader }]}
//         margin={{ left: 40, right: 16, top: 16, bottom: 40 }}
//       />
//       {data && (
//         <Typography variant="body2" color="text.secondary">
//           {t.natureOfCall.total(new Intl.NumberFormat(locale).format(data.total))}
//         </Typography>
//       )}
//     </ChartCard>
//   );
// }

import { useMemo } from "react";
import { Typography } from "@mui/material";
import { BarChart } from "@mui/x-charts/BarChart";
import type { NatureOfCallReport } from "./api";
import { ChartCard } from "./ChartCard";
import type { Copy } from "./copy";

interface Props {
  data: NatureOfCallReport | undefined;
  loading: boolean;
  t: Copy;
  /** BCP-47 tag used for number formatting. */
  locale: string;
}

/** Bar chart: call counts per nature of call (Chart table). */
export function NatureOfCall({ data, loading, t, locale }: Props) {
  // The backend labels blank values "Unspecified"; show the translated text instead.
  const labels = useMemo(
    () => (data?.chart.labels ?? []).map((l) => (l === "Unspecified" ? t.natureOfCall.unspecified : l)),
    [data, t],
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
        xAxis={[{ scaleType: "band", data: labels }]}
        series={[{ data: values, label: t.natureOfCall.countHeader }]}
        margin={{ left: 40, right: 16, top: 16, bottom: 40 }}
      />
      {data && (
        <Typography variant="body2" color="text.secondary">
          {t.natureOfCall.total(new Intl.NumberFormat(locale).format(data.total))}
        </Typography>
      )}
    </ChartCard>
  );
}