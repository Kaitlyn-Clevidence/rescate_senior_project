// Author(s): Kaitlyn Clevidence
// Started: 12-06-2026
// Purpose: the three widths a page can have, so every page lines up with the
// same edges as the top bar's neighbours.

export const PAGE_WIDTH = {
  narrow: 'min(100% - 2rem, 560px)', // a single short form: invite, account setup
  standard: 'min(100% - 2rem, 1100px)', // the chart list
  wide: 'min(100% - 2rem, 1400px)', // the statistics dashboard
  // the chart form: more room at the screen's edges on a big screen, so the sidebar is not jammed against it
  chart: { xs: 'min(100% - 2rem, 1400px)', lg: 'min(100% - 8rem, 1400px)' },
} as const

export const PAGE_PADDING = { xs: 3, sm: 5 } as const

// The chart form. One readable column, always centered on the whole screen, holds
// the title and every screen of the form (including the big clinic / ambulance
// buttons). The summary sidebar sits in the margin at the page's right edge from
// the "lg" breakpoint up, where the margins are wide enough; the column narrows a
// little if it must, so it stays centered. On smaller screens the summary goes
// below the form.
export const FORM_WIDTH = 760
export const SIDEBAR_WIDTH = 260
export const FORM_GAP = 24
