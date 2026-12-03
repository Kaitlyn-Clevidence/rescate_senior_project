// Author(s): Isabel Sullivan
// Start date: 2026-12-02
// Last updated: 2026-12-02
// P5: MVP
// Purpose: the notes and attachments panel for one submitted chart.
// Lists the chart's notes and attachments, and lets staff add a note or
// upload a photo/PDF. Nothing here can edit or delete, so the record only gets larger

import { useEffect, useState, type FormEvent } from 'react'
import {
  Alert, Box, Button, Divider, Link, List, ListItem, Stack, TextField, Typography,
} from '@mui/material'
import {
  addNote, attachmentUrl, listAttachments, listNotes, uploadAttachment,
  type Attachment, type Note, type UploadError,
} from './api'
import { copy, type Language } from './copy'

const ACCEPT = 'image/jpg, image/png, image/heic, application/pdf'

function formatDate(value: string, language: Language): string {
    const date = new Date(value)
    if(Number.isNaN(date.getTime())) {
        return value
    }
    return date.toLocaleString(language === 'es' ? 'en' : 'en-US', {dateStyle: 'medium', timeStyle: 'short'})
}

function formatSize(bytes: number | null): string {
    if(bytes === null){
        return ''
    }
    if(bytes<1024){
        return `${bytes} B`
    }
    if(bytes < 1024*1024){
        return `${Math.round(bytes/1024)} KB`
    }
    return `${(bytes/(1024*1024)).toFixed(1)} MB`
}

export function ChartAddenda({chartId, language}: {chartId: number; language: Language}){
    const text = copy[language]
    const [notes,setNotes] = useState<Note[]>([])
    const [attachments, setAttachments] = useState<Attachment[]>([])
    const [loadFailed, setLoadFailed] = useState(false)

    const [noteText, setNoteText] = useState('')
    const [reason, setReason] = useState('')
    const [file, setFile] = useState<File | null>(null)

    const [isAdding, setIsAdding] = useState(false)
    const [isUploading, setIsUploading] = useState(false)
    const [message, setMessage] = useState<UploadError | null>(null)

    useEffect(() => {
        let cancelled = false
        Promise.all([listNotes(chartId), listAttachments(chartId)]).then(([n,a]) => {if (!cancelled) {setNotes(n); setAttachments(a); setLoadFailed(false)}},
        () => {if (!cancelled) setLoadFailed(true)},)
        return () => {cancelled = true}
        }, [chartId])

    async function submitNote(event: FormEvent){
        event.preventDefault()
        if(noteText.trim() ==='' || reason.trim() === '') {
            return
        }
        setIsAdding(true)
        setMessage(null)
        const result = await addNote(chartId, noteText, reason)
        setIsAdding(false)
        if(result.ok){
            setNoteText('')
            setReason('')
            setNotes(await listNotes(chartId))
        } else {
            setMessage(result.error)
        }
    }

    async function submitFile(event: FormEvent){
        event.preventDefault()
        if(!file){
            {setMessage('missing_file')}
            return
        }
        setIsUploading(true)
        setMessage(null)
        const result = await uploadAttachment(chartId, file)
        setIsUploading(false)
        if(result.ok){
            setFile(null)
            setAttachments(await listAttachments(chartId))
        } else {
            setMessage(result.error)
        }
    }

    const notSubmitted = message === 'chart_not_submitted'
    return (
        <Box sx={{ mt: 3 }}>
      <Divider sx={{ mb: 2 }} />
      <Typography variant="h6" component="h3" sx={{ mb: 1 }}>{text.heading}</Typography>

      {loadFailed && <Alert severity="warning" sx={{ mb: 2 }}>{text.loadError}</Alert>}
      {notSubmitted && <Alert severity="info" sx={{ mb: 2 }}>{text.notSubmitted}</Alert>}
      {message && !notSubmitted && (
        <Alert severity="error" sx={{ mb: 2 }}>{text.errors[message]}</Alert>
      )}

      {/* Notes */}
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{text.notesHeading}</Typography>
      {notes.length === 0 ? (
        <Typography color="text.secondary" sx={{ mb: 1 }}>{text.noNotes}</Typography>
      ) : (
        <List dense>
          {notes.map((n) => (
            <ListItem key={n.note_id} disableGutters sx={{ display: 'block' }}>
              <Typography sx={{ whiteSpace: 'pre-wrap' }}>{n.note}</Typography>
              <Typography variant="body2" color="text.secondary">
                {n.reason} · {text.addedBy} {formatDate(n.date_added, language)} · {text.systemUser}
              </Typography>
            </ListItem>
          ))}
        </List>
      )}

      {!notSubmitted && (
        <Stack component="form" spacing={1.5} onSubmit={submitNote} sx={{ mb: 3, mt: 1 }}>
          <TextField
            label={text.noteLabel}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            required multiline minRows={2}
          />
          <TextField
            label={text.reasonLabel}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
          />
          <Box>
            <Button type="submit" variant="contained" disabled={isAdding}>
              {isAdding ? text.adding : text.addNote}
            </Button>
          </Box>
        </Stack>
      )}

      {/* Attachments */}
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{text.attachmentsHeading}</Typography>
      {attachments.length === 0 ? (
        <Typography color="text.secondary" sx={{ mb: 1 }}>{text.noAttachments}</Typography>
      ) : (
        <List dense>
          {attachments.map((a) => (
            <ListItem key={a.attachment_uuid} disableGutters
              secondaryAction={
                <Link href={attachmentUrl(a.attachment_uuid)} target="_blank" rel="noopener">{text.view}</Link>
              }>
              <Typography variant="body2">
                {a.original_name ?? a.attachment_uuid}
                {a.size_bytes !== null && ` · ${formatSize(a.size_bytes)}`}
                {` · ${formatDate(a.uploaded_at, language)}`}
              </Typography>
            </ListItem>
          ))}
        </List>
      )}

      {!notSubmitted && (
        <Stack component="form" spacing={1.5} onSubmit={submitFile} sx={{ mt: 1 }}>
          <Button component="label" variant="outlined" sx={{ alignSelf: 'flex-start' }}>
            {file ? file.name : text.fileLabel}
            <input
              type="file" hidden accept={ACCEPT}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Button>
          <Typography variant="caption" color="text.secondary">{text.fileHelp}</Typography>
          <Box>
            <Button type="submit" variant="contained" disabled={isUploading || !file}>
              {isUploading ? text.uploading : text.upload}
            </Button>
          </Box>
        </Stack>
      )}
    </Box>
    )
}