// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: every nature of call must have an English and a Spanish label
// (everything is bilingual), and the labels must be usable on the form.

import { describe, expect, it } from "vitest";
import { NATURES_OF_CALL } from "../src/domain/Chart.js";
import { NATURE_LABELS } from "../src/domain/natureLabels.js";

describe("nature of call labels", () => {
  it.each(NATURES_OF_CALL)("%s has an English and a Spanish label", (nature) => {
    const label = NATURE_LABELS[nature];

    expect(label.en.trim()).not.toBe("");
    expect(label.es.trim()).not.toBe("");
  });

  it("has no label for a nature that does not exist", () => {
    expect(Object.keys(NATURE_LABELS).sort()).toEqual([...NATURES_OF_CALL].sort());
  });

  it("never gives two natures the same label, so a medic can tell them apart", () => {
    const english = Object.values(NATURE_LABELS).map((l) => l.en.toLowerCase());
    const spanish = Object.values(NATURE_LABELS).map((l) => l.es.toLowerCase());

    expect(new Set(english).size).toBe(english.length);
    expect(new Set(spanish).size).toBe(spanish.length);
  });

  it("uses the sponsor's exact Spanish for the natures they provided", () => {
    expect(NATURE_LABELS.abd_pain.es).toBe("Dolor abdominal");
    expect(NATURE_LABELS.stroke.es).toBe("Accidente cerebrovascular");
    expect(NATURE_LABELS.cardiac_arrest_death.es).toBe("Paro cardíaco/Muerte");
    expect(NATURE_LABELS.nausea_vomiting.es).toBe("Náuseas/vómitos");
    expect(NATURE_LABELS.heat_injury.es).toBe("Lesión por calor");
    expect(NATURE_LABELS.cold_injury.es).toBe("Lesión por frío");
    expect(NATURE_LABELS.wound_check.es).toBe("Revisión de la herida");
  });
});
