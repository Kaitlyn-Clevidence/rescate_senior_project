-- Author(s): Kaitlyn Clevidence
-- Start date: 2026-11-24
-- P5: MVP
-- Purpose: the schema gaps left after 0005: estimated age on the patient,
-- blood glucose in vitals, a crew identity rule, and the audit log.

ALTER TABLE patients
    ADD COLUMN estimated_age INT UNSIGNED NULL,
    ADD CONSTRAINT chk_patients_estimated_age CHECK (estimated_age BETWEEN 0 AND 130);

-- Age is no longer recorded per visit on the chart
ALTER TABLE chart_patient_info
    DROP COLUMN estimated_age;

-- Blood glucose in mg/dL, needed for the Diabetic problem short form
ALTER TABLE vitals
    ADD COLUMN blood_glucose INT UNSIGNED NULL;

ALTER TABLE chart_crew
    ADD CONSTRAINT chk_chart_crew_identity CHECK (user_id IS NOT NULL OR name IS NOT NULL);

CREATE TABLE IF NOT EXISTS audit_log (
    audit_id INT UNSIGNED AUTO_INCREMENT,
    user_id INT UNSIGNED NULL,
    action VARCHAR(50) NOT NULL,
    entity VARCHAR(50) NULL,
    entity_id VARCHAR(50) NULL,
    ip_address VARCHAR(45) NULL,
    user_agent VARCHAR(255) NULL,
    details JSON NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (audit_id),
    KEY idx_audit_user_time (user_id, created_at),
    KEY idx_audit_entity (entity, entity_id),
    KEY idx_audit_time (created_at),
    FOREIGN KEY (user_id) REFERENCES users(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
