// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// Updated: 12-06-2026
// P5: MVP
// Purpose: one chart section (vitals, medications, ...): either one set of
// fields, or a list of rows the user can add to and remove from.

import { Box, Button, Card, CardContent, Stack, Typography } from '@mui/material'
import { copy } from './copy'
import { FieldInput } from './FieldInput'
import { rowName, sectionTitle } from './labels'
import type { FieldDescription, Language } from './types'

interface Props {
  section: string
  many: boolean
  fields: Record<string, FieldDescription>
  value: unknown
  onChange: (value: unknown) => void
  language: Language
  messages: Record<string, string> 
  hideFields?: string[]
  hideTitle?: boolean
}

type Row = Record<string, unknown>

export function SectionForm({ section, many, fields, value, onChange, language, messages, hideFields = [], hideTitle }: Props) {
  const text = copy[language]
  const names = Object.keys(fields).filter((n) => !hideFields.includes(n))

  const drawRow = (row: Row, path: string, update: (next: Row) => void) => (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
      {names.map((name) => (
        <FieldInput
          key={name}
          section={section}
          name={name}
          description={fields[name]}
          value={row[name]}
          onChange={(v) => update({ ...row, [name]: v })}
          language={language}
          error={messages[`${path}.${name}`]}
          idPrefix={path.replaceAll('.', '-')}
        />
      ))}
    </Box>
  )

  if (!many) {
    const row = (value && !Array.isArray(value) ? value : {}) as Row
    return (
      <Stack spacing={2} component="section" aria-label={sectionTitle(section, language)}>
        {!hideTitle && <Typography variant="h5" component="h2">{sectionTitle(section, language)}</Typography>}
        {drawRow(row, `sections.${section}`, onChange)}
      </Stack>
    )
  }

  const rows = (Array.isArray(value) ? value : []) as Row[]
  const noun = rowName(section, language)
  return (
    <Stack spacing={2} component="section" aria-label={sectionTitle(section, language)}>
      {!hideTitle && <Typography variant="h5" component="h2">{sectionTitle(section, language)}</Typography>}
      {rows.map((row, i) => (
        <Card key={i} variant="outlined">
          <CardContent>
            <Stack spacing={2}>
              <Typography variant="subtitle2">{`${noun} ${i + 1}`}</Typography>
              {drawRow(row, `sections.${section}.${i}`, (next) => onChange(rows.map((r, j) => (j === i ? next : r))))}
              <div>
                <Button size="small" color="error" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                  {`${text.buttons.remove} ${noun} ${i + 1}`}
                </Button>
              </div>
            </Stack>
          </CardContent>
        </Card>
      ))}
      <div>
        <Button variant="outlined" onClick={() => onChange([...rows, {}])}>{text.buttons.add(noun)}</Button>
      </div>
    </Stack>
  )
}
