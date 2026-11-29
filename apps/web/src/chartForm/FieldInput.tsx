// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: one input, drawn from the field's description (type, choices,
// limits) that the API serves at GET /form/fields. Every field of every
// section goes through here, so a new field needs no new screen code.

import { Checkbox, FormControlLabel, FormGroup, FormHelperText, FormLabel, TextField } from '@mui/material'
import { choiceLabel, fieldLabel } from './labels'
import { NowButton } from './NowButton'
import type { FieldDescription, Language } from './types'

interface Props {
  section: string
  name: string
  description: FieldDescription
  value: unknown
  onChange: (value: unknown) => void
  language: Language
  error?: string
  idPrefix: string
}

const NUMBER_TYPES = new Set(['int', 'uint', 'number'])

export function FieldInput({ section, name, description, value, onChange, language, error, idPrefix }: Props) {
  const label = fieldLabel(section, name, language)
  const id = `${idPrefix}-${name}`
  const required = description.required

  if (description.type === 'boolean') {
    return (
      <div>
        <FormControlLabel
          control={<Checkbox checked={value === true} onChange={(e) => onChange(e.target.checked)} />}
          label={label}
        />
        {error && <FormHelperText error>{error}</FormHelperText>}
      </div>
    )
  }

  if (description.type === 'choices') {
    const chosen = Array.isArray(value) ? (value as string[]) : []
    return (
      <FormGroup aria-labelledby={`${id}-label`}>
        <FormLabel id={`${id}-label`} error={Boolean(error)}>{label}</FormLabel>
        {(description.values ?? []).map((option) => (
          <FormControlLabel
            key={option}
            label={choiceLabel(section, name, option, language)}
            control={
              <Checkbox
                checked={chosen.includes(option)}
                onChange={(e) =>
                  onChange(e.target.checked ? [...chosen, option] : chosen.filter((c) => c !== option))
                }
              />
            }
          />
        ))}
        {error && <FormHelperText error>{error}</FormHelperText>}
      </FormGroup>
    )
  }

  if (description.type === 'choice') {
    return (
      <TextField
        select
        id={id}
        label={label}
        required={required}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onChange(e.target.value)}
        error={Boolean(error)}
        helperText={error}
        fullWidth
        slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
      >
        <option value="" />
        {(description.values ?? []).map((option) => (
          <option key={option} value={option}>{choiceLabel(section, name, option, language)}</option>
        ))}
      </TextField>
    )
  }

  if (NUMBER_TYPES.has(description.type)) {
    return (
      <TextField
        id={id}
        type="number"
        label={label}
        required={required}
        value={value === undefined || value === null ? '' : String(value)}
        onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
        error={Boolean(error)}
        helperText={error}
        fullWidth
        slotProps={{
          htmlInput: {
            min: description.min,
            max: description.max,
            step: description.type === 'number' ? 'any' : 1,
            inputMode: description.type === 'number' ? 'decimal' : 'numeric',
          },
        }}
      />
    )
  }

  if (description.type === 'datetime' || description.type === 'date') {
    return (
      <TextField
        id={id}
        type={description.type === 'date' ? 'date' : 'datetime-local'}
        label={label}
        required={required}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onChange(e.target.value)}
        error={Boolean(error)}
        helperText={error}
        fullWidth
        slotProps={{
          inputLabel: { shrink: true },
          input: description.type === 'datetime' && (typeof value !== 'string' || value === '')
            ? { endAdornment: <NowButton label={label} language={language} onNow={onChange} /> }
            : undefined,
        }}
      />
    )
  }

  const long = (description.max_length ?? 0) > 255
  return (
    <TextField
      id={id}
      label={label}
      required={required}
      value={typeof value === 'string' ? value : ''}
      onChange={(e) => onChange(e.target.value)}
      error={Boolean(error)}
      helperText={error}
      fullWidth
      multiline={long}
      minRows={long ? 3 : undefined}
      slotProps={{ htmlInput: { maxLength: description.max_length } }}
    />
  )
}

