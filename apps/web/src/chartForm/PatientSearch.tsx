// Author(s): Kaitlyn Clevidence
// Started: 12-06-2026
// P5: MVP
// Purpose: finds an existing patient by first and last name on the new chart's
// patient screen. Picking a match fills in the patient number for the chart.

import { Alert, List, ListItemButton, ListItemText, Stack, TextField } from '@mui/material'
import { useEffect, useState } from 'react'
import { api } from './api'
import { copy } from './copy'
import type { Language, PatientMatch } from './types'

interface Props {
  language: Language
  selectedId: string
  error?: string
  onSelect: (patientId: string) => void
}

const describe = (p: PatientMatch, language: Language) => {
  const born = p.birth_date ? p.birth_date.slice(0, 10) : null
  const age = p.estimated_age !== null ? `${p.estimated_age} ${language === 'es' ? 'años' : 'yrs'}` : null
  return [born ?? age, p.gender].filter(Boolean).join(' · ')
}

export function PatientSearch({ language, selectedId, error, onSelect }: Props) {
  const text = copy[language].patient
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<PatientMatch[] | null>(null)
  const [failed, setFailed] = useState(false)

  // search as the user types, a moment after they pause; a late answer to an older search is ignored
  useEffect(() => {
    if (query.trim() === '') { setMatches(null); setFailed(false); return }
    let current = true
    const timer = setTimeout(async () => {
      try {
        const found = await api.searchPatients(query)
        if (current) { setMatches(found); setFailed(false) }
      } catch {
        if (current) { setMatches(null); setFailed(true) }
      }
    }, 300)
    return () => { current = false; clearTimeout(timer) }
  }, [query])

  return (
    <Stack spacing={2}>
      <TextField
        autoFocus
        fullWidth
        label={text.searchLabel}
        helperText={text.searchHint}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {error && <Alert severity="error">{error}</Alert>}
      {failed && <Alert severity="error">{text.searchFailed}</Alert>}
      {matches !== null && matches.length === 0 && <Alert severity="info">{text.noMatches}</Alert>}

      {matches !== null && matches.length > 0 && (
        <List dense disablePadding aria-label={text.matches}>
          {matches.map((p) => (
            <ListItemButton
              key={p.patient_id}
              selected={String(p.patient_id) === selectedId}
              onClick={() => onSelect(String(p.patient_id))}
            >
              <ListItemText
                primary={`${p.first_name ?? ''} ${p.last_name ?? ''}`.trim()}
                secondary={[`#${p.patient_id}`, describe(p, language)].filter(Boolean).join(' · ')}
              />
            </ListItemButton>
          ))}
        </List>
      )}

      {selectedId && <Alert severity="success">{text.selected} #{selectedId}</Alert>}
    </Stack>
  )
}
