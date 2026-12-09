// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: the Audit log page (FR11), for admins only: a table of who did what
// and when, newest first, with filters for the action, a chart number and a
// date range. The API does the filtering and paging; this page asks for 50
// entries at a time and adds the next 50 when "Load more" is pressed.

import { useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Divider, LinearProgress, Paper, TextField, Typography } from '@mui/material'
import { PageHeader } from '../layout/PageHeader'
import { DateField } from '../components/DateField'
import {
  AUDIT_PAGE_SIZE,
  NO_AUDIT_FILTERS,
  describeDetails,
  loadAuditPage,
  type AuditEntry,
  type AuditFilters,
} from './api'
import { copy, type Language } from './copy'

interface Props {
  language: Language
  // reports 401 so the whole app can return to the sign-in page
  checkSignedIn: (response: Response) => Response
}

const GRID = { xs: '1fr', md: 'minmax(0, 1.4fr) minmax(0, 1.2fr) minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.6fr)' }

export default function AuditPage({ language, checkSignedIn }: Props) {
  const t = copy[language]
  const locale = language === 'es' ? 'es' : 'en'
  const [filters, setFilters] = useState<AuditFilters>(NO_AUDIT_FILTERS)
  // what the server is asked for: a typed chart number waits for a pause in typing
  const [applied, setApplied] = useState<AuditFilters>(NO_AUDIT_FILTERS)
  const [entries, setEntries] = useState<AuditEntry[] | null>(null)
  const [error, setError] = useState<keyof typeof t.errors | null>(null)
  const [busy, setBusy] = useState(true)
  const [more, setMore] = useState(false) // the last page was full, so there may be another
  const request = useRef<AbortController | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setApplied(filters), filters.chartId === applied.chartId ? 0 : 300)
    return () => clearTimeout(timer)
  }, [filters, applied.chartId])

  const badRange = applied.from !== '' && applied.to !== '' && applied.from > applied.to
  const isFiltered = JSON.stringify(filters) !== JSON.stringify(NO_AUDIT_FILTERS)

  // offset 0 replaces the list, later offsets add to it
  async function fetchPage(offset: number): Promise<void> {
    request.current?.abort() // a newer search makes the older answer irrelevant
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    try {
      const result = await loadAuditPage(applied, offset, checkSignedIn, controller.signal)
      if (controller.signal.aborted) return
      if (!result.ok) {
        setError(result.error)
        return
      }
      setError(null)
      setEntries((current) => (offset === 0 ? result.entries : [...(current ?? []), ...result.entries]))
      setMore(result.entries.length === AUDIT_PAGE_SIZE)
    } catch (caught) {
      if ((caught as { name?: string }).name !== 'AbortError') setError('network')
    } finally {
      if (request.current === controller) setBusy(false)
    }
  }

  useEffect(() => {
    if (badRange) return
    void fetchPage(0)
    return () => request.current?.abort()
    // fetchPage reads `applied`, which is what this effect depends on
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applied, badRange])

  const set = (change: Partial<AuditFilters>) => setFilters((current) => ({ ...current, ...change }))
  const actionName = (code: string) => t.actions[code] ?? code

  return (
    <Box component="section" aria-label={t.title}>
      <PageHeader title={t.title} subtitle={t.subtitle} />

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, mb: 3, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: '1.6fr 1fr 1fr 1fr auto' }, alignItems: 'center' }}>
        <TextField
          select
          label={t.action}
          value={filters.action}
          onChange={(e) => set({ action: e.target.value })}
          slotProps={{ select: { native: true } }}
          sx={{ gridColumn: { xs: '1 / -1', md: 'auto' } }}
        >
          <option value="">{t.allActions}</option>
          {Object.keys(t.actions).map((code) => (
            <option key={code} value={code}>{actionName(code)}</option>
          ))}
        </TextField>
        <TextField
          label={t.chartId}
          value={filters.chartId}
          onChange={(e) => set({ chartId: e.target.value.replace(/\D/g, '').slice(0, 10) })}
          slotProps={{ htmlInput: { inputMode: 'numeric' } }}
        />
        <DateField label={t.from} value={filters.from} max={filters.to} onChange={(from) => set({ from })} />
        <DateField label={t.to} value={filters.to} min={filters.from} onChange={(to) => set({ to })} />
        <Button
          onClick={() => setFilters(NO_AUDIT_FILTERS)}
          disabled={!isFiltered}
          sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, justifySelf: { xs: 'start', md: 'auto' } }}
        >
          {t.clear}
        </Button>
      </Paper>

      {badRange && <Alert severity="warning" sx={{ mb: 2 }}>{t.badRange}</Alert>}
      {error && !badRange && <Alert severity="error" sx={{ mb: 2 }}>{t.errors[error]}</Alert>}

      {!badRange && (
        <Box aria-busy={busy}>
          <Box sx={{ minHeight: 28, mb: 1, display: 'flex', alignItems: 'center' }}>
            <Typography variant="body2" color="text.secondary" role="status">
              {entries === null ? (error ? '' : t.loading) : entries.length > 0 ? t.count(entries.length) : ''}
            </Typography>
          </Box>
          <LinearProgress sx={{ height: 2, mb: 1, visibility: busy ? 'visible' : 'hidden' }} aria-hidden />

          {entries !== null && entries.length === 0 && (
            <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
              <Typography color="text.secondary" role="status">{isFiltered ? t.none : t.empty}</Typography>
            </Paper>
          )}

          {entries !== null && entries.length > 0 && (
            <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
              <Box
                aria-hidden
                sx={{ display: { xs: 'none', md: 'grid' }, gridTemplateColumns: GRID, gap: 2, px: 2, py: 1, bgcolor: 'action.hover', color: 'text.secondary' }}
              >
                {[t.when, t.who, t.what, t.chart, t.where, t.details].map((heading) => (
                  <Typography key={heading} variant="overline" sx={{ fontWeight: 700 }}>{heading}</Typography>
                ))}
              </Box>
              {entries.map((entry, index) => (
                <Box key={entry.audit_id} component="article">
                  <Divider sx={{ display: index === 0 ? { xs: 'none', md: 'block' } : 'block' }} />
                  <Box sx={{ display: 'grid', gridTemplateColumns: GRID, gap: { xs: 0.5, md: 2 }, px: 2, py: 1.5, alignItems: 'start' }}>
                    <Typography variant="body2">
                      {new Date(entry.created_at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'medium' })}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                      {entry.user_name ?? (entry.user_id !== null ? t.user(entry.user_id) : t.system)}
                    </Typography>
                    <Typography variant="body2">{actionName(entry.action)}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {entry.entity === 'chart' && entry.entity_id ? t.chartLabel(entry.entity_id) : '—'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }} title={entry.user_agent ?? undefined}>
                      {entry.ip_address ?? '—'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                      {describeDetails(entry.details) || '—'}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Paper>
          )}

          {entries !== null && more && (
            <Box sx={{ textAlign: 'center', mt: 2 }}>
              <Button variant="outlined" disabled={busy} onClick={() => void fetchPage(entries.length)}>
                {busy ? t.loading : t.more}
              </Button>
            </Box>
          )}
        </Box>
      )}
    </Box>
  )
}
