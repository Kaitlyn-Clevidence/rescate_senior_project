// Author(s): Kaitlyn Clevidence
// Started: 12-06-2026
// P5: MVP
// Purpose: what the "Notes & attachments" step accepts. The server checks the
// real file bytes again; this only spares a person a failed submit.

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024
const ALLOWED = ['image/jpeg', 'image/png', 'image/heic', 'application/pdf']
const ALLOWED_EXT = /\.(jpe?g|png|heic|pdf)$/i

export const saveExtras = {
  isAllowedType: (file: File) => ALLOWED.includes(file.type) || ALLOWED_EXT.test(file.name),
}
