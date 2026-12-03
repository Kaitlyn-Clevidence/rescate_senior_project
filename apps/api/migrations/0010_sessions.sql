-- Author(s): Kaitlyn Clevidence
-- Start date: 2026-12-01
-- P5: MVP 
-- Purpose: table for user session management
-- and updating users table to track failed login attempts

ALTER TABLE users
    ADD column failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0,
    ADD column locked_until DATETIME NULL;

CREATE TABLE IF NOT EXISTS sessions (
    session_id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
    user_id INT UNSIGNED NOT NULL,
    token_hash CHAR(64) UNIQUE NOT NULL,
    created_at DATETIME NOT NULL,
    expires_at DATETIME NOT NULL,
    last_used_at DATETIME NOT NULL,
    KEY idx_sessions_expires (expires_at),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;