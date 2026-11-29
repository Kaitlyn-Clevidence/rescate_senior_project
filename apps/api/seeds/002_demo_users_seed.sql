-- Author(s): Kaitlyn Clevidence
-- Start date: 2026-11-28
-- Last updated: 2026-11-28
-- P5: MVP
-- Purpose: fake staff for development

SET NAMES utf8mb4;

INSERT INTO users
    (username, password_hash, email, phone, name, role, certifications, language_preferred, is_active)
VALUES
    ('demo_admin',     'demo-not-a-real-hash', 'admin.demo@example.test',     NULL, 'Demo Admin',        'admin',    NULL,         'en', TRUE),
    ('demo_provider1', 'demo-not-a-real-hash', 'provider1.demo@example.test', NULL, 'Demo Provider One', 'provider', 'EMT-Paramedic', 'en', TRUE),
    ('demo_provider2', 'demo-not-a-real-hash', 'provider2.demo@example.test', NULL, 'Demo Provider Two', 'provider', 'EMT-Basic',     'es', TRUE),
    ('demo_provider3', 'demo-not-a-real-hash', 'provider3.demo@example.test', NULL, 'Demo Provider Three', 'provider', 'EMT-Intermediate', 'es', TRUE),
    ('demo_trainee',   'demo-not-a-real-hash', 'trainee.demo@example.test',   NULL, 'Demo Trainee',      'trainee',  NULL,         'en', TRUE),
    ('demo_board',     'demo-not-a-real-hash', 'board.demo@example.test',     NULL, 'Demo Board Member', 'board',    NULL,         'en', TRUE)
ON DUPLICATE KEY UPDATE
    name = VALUES(name),
    role = VALUES(role),
    certifications = VALUES(certifications),
    is_active = VALUES(is_active);
