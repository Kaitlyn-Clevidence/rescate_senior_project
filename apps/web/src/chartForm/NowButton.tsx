// Author(s): Kaitlyn Clevidence
// Started: 11-29-2026
// P5: MVP
// Purpose: a small "Now" button that sits inside a date-and-time box and fills
// it with the current time, so a time can be recorded with one tap.

import { Button, InputAdornment } from '@mui/material'
import { localDateTimeValue } from './chartState'
import { copy } from './copy'
import type { Language } from './types'

interface Props {
  label: string 
  language: Language
  onNow: (value: string) => void
  inBox?: boolean 
}

export function NowButton({ label, language, onNow, inBox = true }: Props) {
  const button = (
      <Button
        size="small"
        variant="outlined"
        aria-label={`${copy[language].buttons.now}: ${label}`}
        onClick={() => onNow(localDateTimeValue(new Date()))}
        sx={{ minHeight: 0, minWidth: 0, py: 0.25, px: 1, lineHeight: 1.4, fontSize: '0.75rem' }}
      >
        {copy[language].buttons.now}
      </Button>
  )
  return inBox ? <InputAdornment position="end" sx={{ ml: 0 }}>{button}</InputAdornment> : button
}
