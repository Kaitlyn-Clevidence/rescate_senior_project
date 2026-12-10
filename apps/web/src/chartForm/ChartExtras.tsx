// Author(s): Kaitlyn Clevidence
// Started: 12-06-2026
// Updated: 12-10-2026
// P5: MVP
// Purpose: the "Notes & attachments" step of the new-chart form. Notes and files
// are only collected here; they are saved right after the chart is, using the
// same notes and attachments endpoints the addendum panel uses.

import { Alert, Box, Button, IconButton, List, ListItem, Stack, TextField, Typography } from '@mui/material'
import { useState } from 'react'
import { MAX_ATTACHMENT_BYTES, saveExtras } from './extras'
import { copy } from './copy'
import type { Language } from './types'

interface Props {
  notes: string[]
  files: File[]
  onNotes: (notes: string[]) => void
  onFiles: (files: File[]) => void
  language: Language
  practice: boolean
}

const ACCEPT = 'image/jpeg, image/png, image/heic, application/pdf'

export function ChartExtras({ notes, files, onNotes, onFiles, language, practice }: Props) {
  const text = copy[language].withChart
  const [draft, setDraft] = useState('')
  const [fileError, setFileError] = useState<'fileTooLarge' | 'unsupportedType' | null>(null)

  const addNote = () => {
    if (draft.trim() === '') return
    onNotes([...notes, draft.trim()])
    setDraft('')
  }

  const pickFiles = (picked: FileList | null) => {
    setFileError(null)
    const ok: File[] = []
    for (const file of Array.from(picked ?? [])) {
      if (file.size > MAX_ATTACHMENT_BYTES) setFileError('fileTooLarge')
      else if (!saveExtras.isAllowedType(file)) setFileError('unsupportedType')
      else ok.push(file)
    }
    if (ok.length > 0) onFiles([...files, ...ok])
  }

  return (
    <Stack spacing={3}>
      <Typography variant="body2" color="text.secondary">{text.help}</Typography>
      {practice && <Alert severity="info">{text.practiceNote}</Alert>}

      <Stack spacing={1}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{text.notesHeading}</Typography>
        {notes.length === 0 ? (
          <Typography color="text.secondary">{text.noneYet}</Typography>
        ) : (
          <List dense disablePadding>
            {notes.map((n, i) => (
              <ListItem key={i} disableGutters secondaryAction={
                <IconButton size="small" aria-label={text.remove} onClick={() => onNotes(notes.filter((_, j) => j !== i))}>×</IconButton>
              }>
                <Typography sx={{ whiteSpace: 'pre-wrap', pr: 4 }}>{n}</Typography>
              </ListItem>
            ))}
          </List>
        )}
        <TextField
          label={text.noteLabel}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          multiline
          minRows={2}
        />
        <Box><Button variant="outlined" onClick={addNote} disabled={draft.trim() === ''}>{text.addNote}</Button></Box>
      </Stack>

      <Stack spacing={1}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{text.attachmentsHeading}</Typography>
        {files.length === 0 ? (
          <Typography color="text.secondary">{text.noneYet}</Typography>
        ) : (
          <List dense disablePadding>
            {files.map((f, i) => (
              <ListItem key={`${f.name}-${i}`} disableGutters secondaryAction={
                <IconButton size="small" aria-label={text.remove} onClick={() => onFiles(files.filter((_, j) => j !== i))}>×</IconButton>
              }>
                <Typography variant="body2">{f.name} · {Math.max(1, Math.round(f.size / 1024))} KB</Typography>
              </ListItem>
            ))}
          </List>
        )}
        {fileError && <Alert severity="error">{text[fileError]}</Alert>}
        <Button component="label" variant="outlined" sx={{ alignSelf: 'flex-start' }}>
          {text.chooseFile}
          <input type="file" hidden multiple accept={ACCEPT} onChange={(e) => { pickFiles(e.target.files); e.target.value = '' }} />
        </Button>
        <Typography variant="caption" color="text.secondary">{text.fileHelp}</Typography>
      </Stack>
    </Stack>
  )
}
