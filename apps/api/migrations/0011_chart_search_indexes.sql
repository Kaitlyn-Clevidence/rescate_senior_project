-- Author(s): Kaitlyn Clevidence
-- Start date: 2026-12-06
-- Purpose: indexes for the View Charts search. The date range filter and the
-- sort by date use encounter_date; the sort by name uses last then first name.

CREATE INDEX idx_charts_encounter_date ON charts (encounter_date, chart_id);
CREATE INDEX idx_patients_name ON patients (last_name, first_name);
