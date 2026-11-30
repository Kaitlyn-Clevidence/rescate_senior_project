-- Author(s): Kaitlyn Clevidence
-- Started: 2026-11-29
-- P5: MVP
-- Purpose: no two charts may have the same incident number. Charts without
-- one (older and imported charts) keep NULL, and MySQL allows any number of
-- NULLs in a unique key.

ALTER TABLE charts
    ADD UNIQUE KEY uq_charts_incident_number (incident_number);
