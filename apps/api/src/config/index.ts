// Author(s): Kaitlyn Clevidence, Isabel Sullivan
// Start date: 2026-11-07
// Last updated: 2026-11-28
// P5: MVP
// Purpose: only file that reads env variables; fails if something is missing 

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name}`);
  return value;
}

export const config = {
  db: {
    host: required('DB_HOST'),
    port: Number(required('DB_PORT')),
    user: required('DB_USER'),
    password: required('DB_PASSWORD'),
    database: required('DB_NAME'),
  },
  port: Number(process.env.API_PORT || 3000),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  attachmentsDir: process.env.ATTACHMENTS_DIR || 'attachments',
  
  //Default points to Mailpit in docker, production will set these to mail service provider
  mail: {
    host: process.env.SMTP_HOST || 'localhost',
    port: Number(process.env.SMTP_PORT || 1025),
    user: process.env.SMTP_USER || undefined,
    password: process.env.SMTP_PASSWORD || undefined,
    from: process.env.MAIL_FROM || 'Rescate de San Carlos <no-reply@localhost>',
  },
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  session: {
    idleMinutes: Number(process.env.SESSION_IDLE_MINUTES || 120),
    absoluteHours: Number(process.env.SESSION_ABSOLUTE_HOURS || 12),
  },
  cookieSecure: process.env.NODE_ENV === 'production',
  // DEMO ONLY. Until real login exists, saving a chart needs to know who is
  // saving it. With DEMO_MODE=true the API accepts an "X-Demo-User" header (a
  // user id) as that identity, with no password.
  demoMode: process.env.DEMO_MODE === 'true',
};