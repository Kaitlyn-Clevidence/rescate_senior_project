// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: the web app's tests use a saved copy of GET /form/fields
// (apps/web/test/fixtures/formFields.json) to check that every field has an
// English and a Spanish label. This test fails when the API's field definitions
// change and the saved copy is out of date, so the labels get updated too.
// To refresh the copy, run from apps/api:  npx tsx scripts/write-form-fields-fixture.ts

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { describeFields } from "../src/http/submissionParser.js";

describe("the web app's saved copy of the field definitions", () => {
  it("is up to date with the API", () => {
    const saved = JSON.parse(
      readFileSync(new URL("../../web/test/fixtures/formFields.json", import.meta.url), "utf8")
    );

    expect(saved).toEqual(JSON.parse(JSON.stringify(describeFields())));
  });
});
