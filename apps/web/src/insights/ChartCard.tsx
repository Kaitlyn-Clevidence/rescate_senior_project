// Author(s): Sophia Koshy  
// Start date: 2026-12-1
// Last updated: 2026-12-6
// P5: MVP
// Purpose: holds the card frame, loading bar, empty state and CSV/PDF buttons,
//  so the four chart files don't repeat that code.

import type { ReactNode } from "react";
import { Box, Card, CardContent, LinearProgress, Typography } from "@mui/material";
import type { Copy } from "./copy";

interface ChartCardProps {
  title: string;
  description?: string;
  loading: boolean; // true while a request is in flight
  isEmpty: boolean; // True when there is nothing to chart
  t: Copy;
  children: ReactNode;
}

export function ChartCard({ title, description, loading, isEmpty, t, children }: ChartCardProps) {
  return (
    <Card variant="outlined" sx={{ height: "100%" }}>
      <CardContent>
        <Typography variant="h5" component="h2">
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