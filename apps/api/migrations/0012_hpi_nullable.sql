-- Author(s): Kaitlyn Clevidence
-- Start date: 2026-12-08
-- Purpose: history_of_present_illness is not collected by the short forms, so
-- the column must allow NULL. Until now the service stored an empty string.
-- Requires 0002 migration on DB

ALTER TABLE chart_patient_info
    MODIFY history_of_present_illness TEXT NULL;

-- Empty strings were only a placeholder for "not collected"
UPDATE chart_patient_info
    SET history_of_present_illness = NULL
    WHERE history_of_present_illness = '';
