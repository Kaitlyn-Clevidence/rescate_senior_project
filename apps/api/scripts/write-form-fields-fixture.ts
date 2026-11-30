// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: refreshes the web app's saved copy of GET /form/fields. Run from
// apps/api after changing api fields:  
//      npx tsx scripts/write-form-fields-fixture.ts

import { writeFileSync } from "node:fs";
import { describeFields } from "../src/http/submissionParser.js";

const target = new URL("../../web/test/fixtures/formFields.json", import.meta.url);
writeFileSync(target, JSON.stringify(describeFields(), null, 2) + "\n");
process.stdout.write(`wrote ${target.pathname}\n`);
