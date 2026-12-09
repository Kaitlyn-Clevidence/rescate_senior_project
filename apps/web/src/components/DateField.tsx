// Author(s): Kaitlyn Clevidence
// Started: 12-06-2026
// P5: MVP
// Purpose: the one date / date-and-time box used across the app. It wraps the
// browser's own picker, so each device shows the picker people already know
// (wheel on iOS, dialog on Android, popup on desktop) with no picker library.

import { TextField, type TextFieldProps } from '@mui/material'
import type { MouseEvent, ReactNode } from 'react'

type Props = Omit<TextFieldProps, 'type' | 'value' | 'onChange' | 'slotProps'> & {
  value: string
  onChange: (value: string) => void
  kind?: 'date' | 'datetime'
  min?: string
  max?: string
  endAdornment?: ReactNode
}

export function DateField({ value, onChange, kind = 'date', min, max, endAdornment, ...rest }: Props) {
  return (
    <TextField
      fullWidth
      {...rest}
      type={kind === 'date' ? 'date' : 'datetime-local'}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{
        inputLabel: { shrink: true },
        htmlInput: {
          min: min || undefined,
          max: max || undefined,
          // desktop browsers only open the picker from the small icon; open it from the whole box
          onClick: (e: MouseEvent<HTMLInputElement>) => e.currentTarget.showPicker?.(),
        },
        input: endAdornment ? { endAdornment } : undefined,
      }}
    />
  )
}
