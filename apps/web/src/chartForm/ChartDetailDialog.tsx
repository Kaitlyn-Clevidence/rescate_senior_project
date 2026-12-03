// Author(s): Kaitlyn Clevidence, Isabel Sullivan
// Started: 11-28-2026
// P5: MVP
// Purpose: a window that shows everything in one saved chart. The look-up page
// opens it when a listed chart is clicked, so the person keeps their place in
// the list.

import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material'
import { useEffect, useState } from 'react'
import { api } from './api'
import { copy } from './copy'
import { ChartDetailView } from './ResultView'
import type { ChartDetail, Language } from './types'
import { ChartAddenda } from '../addenda/ChartAddenda'

interface Props {
  chartId: number | null 
  language: Language
  onClose: () => void
}

export function ChartDetailDialog({ chartId, language, onClose }: Props) {
  const text = copy[language]
  const [loaded, setLoaded] = useState<{ id: number; chart: ChartDetail | null } | null>(null)

  useEffect(() => {
    if (chartId === null) return
    let cancelled = false
    api.detail(chartId).then(
      (chart) => { if (!cancelled) setLoaded({ id: chartId, chart }) },
      () => { if (!cancelled) setLoaded({ id: chartId, chart: null }) },
    )
    return () => { cancelled = true }
  }, [chartId])

  const current = loaded && loaded.id === chartId ? loaded : null

  return (
    <Dialog open={chartId !== null} onClose={onClose} fullWidth maxWidth="md" scroll="paper" aria-labelledby="chart-detail-title">
      <DialogTitle id="chart-detail-title">{`${text.result.savedChart} #${chartId ?? ''}`}</DialogTitle>
      <DialogContent dividers>
        {!current && <Typography>{text.result.loadingChart}</Typography>}
        {current && current.chart === null && <Alert severity="warning">{text.result.couldNotLoad}</Alert>}
        {current?.chart && <ChartDetailView chart={current.chart} language={language} hideTitle />}
        {current?.chart && <ChartAddenda chartId={current.chart.chart_id} language={language} />}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{text.buttons.close}</Button>
      </DialogActions>
    </Dialog>
  )
}
