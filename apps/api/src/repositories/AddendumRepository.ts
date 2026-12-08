// Author(s): Isabel Sullivan
// Start date: 2026-11-21
// Last updated: 2026-11-21
// P5: MVP
// Purpose: data layer repository for appending to a chart
// saves and lists notes added to a chart after it is submitted

import type { Kysely } from "kysely";
import type { Database } from "../db/types.js";
import { insertAuditEvent, type AuditOrigin } from "./auditWriter.js";

// One addendum note as the app gets it back
export interface Note {
    note_id: number;
    chart_id: number;
    user_id: number | null;
    note: string;
    reason: string;
    date_added: Date;
}

export interface NewNote {
    chart_id: number;
    user_id: number | null; // null until login exists
    note: string;
    reason: string;
}

export interface AddendumRepository {
    findChart(chartId: number): Promise<{submitted_at: Date | null} | undefined>;
    // The note and its audit row (FR11) are saved together or not at all.
    addNote(note: NewNote, origin?: AuditOrigin): Promise<number>;
    listNotes(chartId: number): Promise<Note[]>;
}

export function createAddendumRepository(db: Kysely<Database>): AddendumRepository {
    return {
        findChart:(chartId) =>
            db
                .selectFrom("charts")
                .select("submitted_at")
                .where("chart_id","=", chartId)
                .executeTakeFirst(),
        
        async addNote(note, origin = {}) {
            return db.transaction().execute(async (trx) => {
                const result = await trx
                    .insertInto("notes")
                    .values({
                        chart_id: note.chart_id,
                        user_id: note.user_id,
                        note: note.note,
                        reason: note.reason,
                    })
                    .executeTakeFirstOrThrow();
                const noteId = Number(result.insertId);
                // The note text and reason are patient information, so only the id goes in.
                await insertAuditEvent(trx, {
                    user_id: note.user_id,
                    action: "chart.note_added",
                    entity: "chart",
                    entity_id: note.chart_id,
                    ...origin,
                    details: { note_id: noteId },
                });
                return noteId;
            });
        },

        listNotes: (chartId) =>
            db
                .selectFrom("notes")
                .select(["note_id","chart_id","user_id","note","reason","date_added"])
                .where("chart_id","=", chartId)
                .orderBy("date_added", "asc")
                .orderBy("note_id", "asc")
                .execute(),

                
    };
}