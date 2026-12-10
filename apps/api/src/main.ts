// Author(s): Sophia Koshy, Isabel Sullivan, Kaitlyn Clevidence
// Start date: 2026-11-06
// Last updated: 2026-11-28
// P5: MVP 
// Purpose: entry point to connect the real database repository to the Fastify app
// also creates the mail and account services for invites, setup, and password resets

import { config } from "./config/index.js";
import { createDb } from "./db/index.js";
import { createChartRepository } from "./repositories/ChartRepository.js";
import { createPatientRepository } from "./repositories/PatientRepository.js";
import { createAccountService } from "./services/AccountService.js";
import { createMailService, createMailTransport } from "./services/MailService.js";
import { createTraumaCauseRepository } from "./repositories/TraumaCauseRepository.js";
import { createUserRepository } from "./repositories/UserRepository.js";
import { createChartService } from "./services/ChartService.js";
import { buildApp } from "./http/app.js";
import { createAddendumRepository } from "./repositories/AddendumRepository.js";
import { createAddendumService } from "./services/AddendumService.js";
import { createAttachmentRepository } from "./repositories/AttachmentRepository.js";
import { createAttachmentService } from "./services/AttachmentService.js";
import { createLocalStorage } from "./services/StorageService.js";
import { createAuditRepository } from "./repositories/AuditRepository.js";
import { createAuthRepository } from "./repositories/AuthRepository.js";
import { createSessionRepository } from "./repositories/SessionRepository.js";
import { createAuthService } from "./services/AuthService.js";
import { createAuditService } from "./services/AuditService.js";
import { createReportService } from "./services/ReportService.js";
import { reportRoutes } from "./http/routes/reportRoutes.js";

const SETUP_LINK_MINUTES = 60 * 24;
const RESET_LINK_MINUTES = 60;

const db = createDb(config.db);

const mail = createMailService(createMailTransport(config.mail), config.mail.from);
const users = createUserRepository(db);
const accounts = createAccountService(users, mail, {
  appUrl: config.appUrl,
  setupLinkMinutes: SETUP_LINK_MINUTES,
  resetLinkMinutes: RESET_LINK_MINUTES,
});
const audit = createAuditRepository(db);
const sessions = createSessionRepository(db);
const auth = createAuthService(
  { auth: createAuthRepository(db), sessions, audit },
  {
    idleMinutes: config.session.idleMinutes,
    absoluteHours: config.session.absoluteHours,
    maxFailedAttempts: 5,
    lockMinutes: 15,
  }
);

const charts = createChartRepository(db);
const reportService = createReportService({ chartRepository: charts });
const patients = createPatientRepository(db);
const traumaCauses = createTraumaCauseRepository(db);
const storage = createLocalStorage(config.attachmentsDir);
const chartService = createChartService({ charts, patients, users, traumaCauses, storage });
const addendumRepository = createAddendumRepository(db);
const addenda = createAddendumService(addendumRepository);
const attachments = createAttachmentService(
  addendumRepository,
  createAttachmentRepository(db),
  storage,
  audit
);
const auditService = createAuditService(audit);

const app = buildApp(
  { charts, patients, audit },
  { accounts, addenda, attachments, auth, audit: auditService },
  { chartService, charts, users, traumaCauses }
);
await app.register(reportRoutes, { prefix: "/reports", reportService });
await sessions.deleteExpired(new Date());
setInterval(() => void sessions.deleteExpired(new Date()), 60 * 60 * 1000).unref();
try {
  await app.listen({ port: config.port, host: "127.0.0.1" });
} catch (error) {
  app.log.error(error);
  await db.destroy();
  process.exit(1);
}
