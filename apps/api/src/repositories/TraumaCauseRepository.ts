// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: data layer repository for the trauma_causes lookup table: the
// dropdown (or buttons) a medic picks from when the nature of call is Trauma.
// Read only. New causes are added as rows (a migration for now; an admin screen
// later), never by changing code. The chart stores only trauma_cause_id.

import type { Kysely } from "kysely";
import type { Database } from "../db/types.js";

export interface TraumaCause {
  trauma_cause_id: number;
  code: string; // stable, for example "motorcycle_accident"
  name_en: string;
  name_es: string;
  is_active: boolean; // a retired cause stays on old charts but is not offered
}

export interface TraumaCauseRepository {
  // The causes to offer on the form, A to Z by English name. The form can
  // re-sort by the language it is showing.
  listActive(): Promise<TraumaCause[]>;
  // These two also find retired causes, so the service can tell "this cause
  // was retired" apart from "there is no such cause".
  findById(traumaCauseId: number): Promise<TraumaCause | undefined>;
  findByCode(code: string): Promise<TraumaCause | undefined>;
}

const CAUSE_COLUMNS = [
  "trauma_cause_id", "code", "name_en", "name_es", "is_active",
] as const;

// MySQL hands back is_active as 0 or 1.
function toTraumaCause(row: {
  trauma_cause_id: number;
  code: string;
  name_en: string;
  name_es: string;
  is_active: number;
}): TraumaCause {
  return { ...row, is_active: row.is_active === 1 };
}

export function createTraumaCauseRepository(
  db: Kysely<Database>
): TraumaCauseRepository {
  return {
    listActive: async () => {
      const rows = await db
        .selectFrom("trauma_causes")
        .select(CAUSE_COLUMNS)
        .where("is_active", "=", 1)
        .orderBy("name_en")
        .execute();
      return rows.map(toTraumaCause);
    },

    findById: async (traumaCauseId) => {
      const row = await db
        .selectFrom("trauma_causes")
        .select(CAUSE_COLUMNS)
        .where("trauma_cause_id", "=", traumaCauseId)
        .executeTakeFirst();
      return row && toTraumaCause(row);
    },

    findByCode: async (code) => {
      const row = await db
        .selectFrom("trauma_causes")
        .select(CAUSE_COLUMNS)
        .where("code", "=", code)
        .executeTakeFirst();
      return row && toTraumaCause(row);
    },
  };
}
