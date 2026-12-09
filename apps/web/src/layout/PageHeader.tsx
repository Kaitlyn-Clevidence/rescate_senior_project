// Author(s): Kaitlyn Clevidence
// Started: 12-06-2026
// Purpose: the heading every page starts with, so they all look the same: the
// organization's name in small capitals, the page title (the page's only h1)
// and an optional line saying what the page is for.

import type { ReactNode } from 'react'
import { Box, Typography } from '@mui/material'

interface Props {
  title: string
  subtitle?: string
  // controls that belong to the page as a whole (such as filters), beside the title
  actions?: ReactNode
}

export function PageHeader({ title, subtitle, actions }: Props) {
  return (
    <Box
      component="header"
      sx={{ mb: 3, display: 'flex', flexWrap: 'wrap', gap: 2, justifyContent: 'space-between', alignItems: 'flex-end' }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="h3" component="h1" sx={{ fontWeight: 800, fontSize: 'clamp(2rem, 5vw, 3rem)', lineHeight: 1.1, color: 'text.primary' }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography color="text.secondary" sx={{ mt: 0.75, maxWidth: READING_WIDTH }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {actions}
    </Box>
  )
}

// the longest a line of running text should get, wherever it appears
export const READING_WIDTH = '65ch'
