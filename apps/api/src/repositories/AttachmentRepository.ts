// Author(s): Kaitlyn Clevidence, Isabel Sullivan
// Start date: 2026-11-16
// Last updated: 2026-11-24
// P5: MVP
// Purpose: data layer repository for the attachments table (signatures,
// photos). It stores and reads metadata only; the file itself is in file
// storage. Insert and read only: there is no update or delete, because an
// attachment belongs to a submitted chart (FR12). Who may download a file is
// decided in the service, not here.

import type { Kysely } from "kysely";
import type { Database } from "../db/types.js";
import { insertAttachment, type NewAttachment } from "./attachmentWriter.js";
import { insertAuditEvent, type AuditOrigin } from "./auditWriter.js";

export type { NewAttachment } from "./attachmentWriter.js";

export interface Attachment {
  attachment_id: number;
  attachment_uuid: string;
  chart_id: number;
  storage_key: string;
  file_type: string | null;
  original_name: string | null;
  size_bytes: number | null;
  uploaded_by: number | null;
  time_captured: Date | null;
  uploaded_at: Date;
}

export interface AttachmentRepository {
  // The row and its audit row (FR11) are saved together or not at all.
  insert(attachment: NewAttachment, origin?: AuditOrigin): Promise<Attachment>;
  findByUuid(attachmentUuid: string): Promise<Attachment | undefined>;
  listByChart(chartId: number): Promise<Attachment[]>;
}

const ATTACHMENT_COLUMNS = [
  "attachment_id", "attachment_uuid", "chart_id", "storage_key",
  "file_type", "original_name", "size_bytes", "uploaded_by", "time_captured", "uploaded_at",
] as const;

export function createAttachmentRepository(
  db: Kysely<Database>
): AttachmentRepository {
  return {
    insert: async (attachment, origin = {}) =>
      db.transaction().execute(async (trx) => {
        const { attachment_id, attachment_uuid } = await insertAttachment(trx, attachment);
        await insertAuditEvent(trx, {
          user_id: attachment.uploaded_by ?? null,
          action: "chart.attachment_added",
          entity: "chart",
          entity_id: attachment.chart_id,
          ...origin,
          details: { attachment_uuid, file_type: attachment.file_type ?? null },
        });
        return trx
          .selectFrom("attachments")
          .select(ATTACHMENT_COLUMNS)
          .where("attachment_id", "=", attachment_id)
          .executeTakeFirstOrThrow();
      }),

    findByUuid: (attachmentUuid) =>
      db
        .selectFrom("attachments")
        .select(ATTACHMENT_COLUMNS)
        .where("attachment_uuid", "=", attachmentUuid)
        .executeTakeFirst(),

    listByChart: (chartId) =>
      db
        .selectFrom("attachments")
        .select(ATTACHMENT_COLUMNS)
        .where("chart_id", "=", chartId)
        .orderBy("attachment_id")
        .execute(),
  };
}
