// Author(s): Sophia Koshy  
// Start date: 2026-12-1
// Last updated: 2026-12-1
// P5: MVP
// Purpose: holds the card frame, loading bar, empty state and CSV/PDF buttons,
//  so the four chart files don't repeat that code.

// import { ReactNode, useRef, useState } from "react";
// import { Alert, Box, Button, Card, CardContent, LinearProgress, Stack, Typography } from "@mui/material";
// import { ChartExportData, exportChartAsCsv, exportChartAsPdf } from "./chartExport";
// import type { Copy } from "./copy";

// interface ChartCardProps {
//   title: string;
//   description?: string;
//   /** Data for the CSV/PDF export. Null hides the export buttons. */
//   exportData: ChartExportData | null;
//   /** True while a request is in flight. */
//   loading: boolean;
//   /** True when there is nothing to chart (shows the "no data" text). */
//   isEmpty: boolean;
//   t: Copy;
//   children: ReactNode;
// }

// /**
//  * Shared frame for every dashboard chart: title, export buttons, loading bar
//  * and empty state. Only the chart area is captured for the PDF, so the buttons
//  * never appear in it.
//  */
// export function ChartCard({ title, description, exportData, loading, isEmpty, t, children }: ChartCardProps) {
//   const chartRef = useRef<HTMLDivElement>(null);
//   const [exporting, setExporting] = useState(false);
//   const [exportError, setExportError] = useState(false);

//   async function run(action: () => Promise<void> | void) {
//     setExporting(true);
//     setExportError(false);
//     try {
//       await action();
//     } catch {
//       setExportError(true);
//     } finally {
//       setExporting(false);
//     }
//   }

//   const canExport = exportData !== null && !isEmpty && !exporting;

//   return (
//     <Card variant="outlined" sx={{ height: "100%" }}>
//       <CardContent>
//         <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
//           <Box>
//             <Typography variant="h6" component="h2">
//               {title}
//             </Typography>
//             {description && (
//               <Typography variant="body2" color="text.secondary">
//                 {description}
//               </Typography>
//             )}
//           </Box>
//           {exportData && (
//             <Stack direction="row" spacing={1}>
//               <Button size="small" variant="outlined" disabled={!canExport} onClick={() => run(() => exportChartAsCsv(exportData))}>
//                 {t.common.exportCsv}
//               </Button>
//               <Button
//                 size="small"
//                 variant="outlined"
//                 disabled={!canExport}
//                 onClick={() => chartRef.current && run(() => exportChartAsPdf(chartRef.current!, exportData))}
//               >
//                 {exporting ? t.common.exporting : t.common.exportPdf}
//               </Button>
//             </Stack>
//           )}
//         </Stack>

//         {exportError && (
//           <Alert severity="error" sx={{ mt: 1 }}>
//             {t.common.exportFailed}
//           </Alert>
//         )}

//         <Box sx={{ height: 4, mt: 1 }}>{loading && <LinearProgress aria-label={t.common.loading} />}</Box>

//         <Box ref={chartRef} sx={{ mt: 1, bgcolor: "background.paper" }}>
//           {isEmpty && !loading ? (
//             <Typography color="text.secondary" sx={{ py: 6, textAlign: "center" }}>
//               {t.common.noData}
//             </Typography>
//           ) : (
//             children
//           )}
//         </Box>
//       </CardContent>
//     </Card>
//   );
// }

import type { ReactNode } from "react";
import { Box, Card, CardContent, LinearProgress, Typography } from "@mui/material";
import type { Copy } from "./copy";

interface ChartCardProps {
  title: string;
  description?: string;
  /** True while a request is in flight. */
  loading: boolean;
  /** True when there is nothing to chart (shows the "no data" text). */
  isEmpty: boolean;
  t: Copy;
  children: ReactNode;
}

/** Shared frame for every dashboard chart: title, loading bar and empty state. */
export function ChartCard({ title, description, loading, isEmpty, t, children }: ChartCardProps) {
  return (
    <Card variant="outlined" sx={{ height: "100%" }}>
      <CardContent>
        <Typography variant="h6" component="h2">
          {title}
        </Typography>
        {description && (
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
        )}

        <Box sx={{ height: 4, mt: 1 }}>{loading && <LinearProgress aria-label={t.common.loading} />}</Box>

        <Box sx={{ mt: 1 }}>
          {isEmpty && !loading ? (
            <Typography color="text.secondary" sx={{ py: 6, textAlign: "center" }}>
              {t.common.noData}
            </Typography>
          ) : (
            children
          )}
        </Box>
      </CardContent>
    </Card>
  );
}