// Author(s): Sophia Koshy, Isabel Sullivan, Kaitlyn Clevidence
// Start date: 2026-11-06
// Last updated: 2026-11-28
// P5: MVP 
// Purpose: entry point to connect the real database repository to the Fastify app
// also creates the mail and account services for invites and setup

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
import { createReportService } from "./services/ReportService.js";
import { reportRoutes } from "./http/routes/reportRoutes.js";

const SETUP_LINK_MINUTES = 60 * 24;

const db = createDb(config.db);

const mail = createMailService(createMailTransport(config.mail), config.mail.from);
const users = createUserRepository(db);
const accounts = createAccountService(users, mail, {
  appUrl: config.appUrl,
  setupLinkMinutes: SETUP_LINK_MINUTES,
});

const charts = createChartRepository(db);
const reportService = createReportService({ chartRepository: charts });
const patients = createPatientRepository(db);
const traumaCauses = createTraumaCauseRepository(db);
const chartService = createChartService({ charts, patients, users, traumaCauses });
const addendumRepository = createAddendumRepository(db);
const addenda = createAddendumService(addendumRepository);
const attachments = createAttachmentService(
  addendumRepository,
  createAttachmentRepository(db),
  createLocalStorage(config.attachmentsDir)
);

const app = buildApp(
  { charts, patients },
  { accounts, addenda, attachments, },
  { chartService, charts, users, traumaCauses, demoMode: config.demoMode }
);
if (config.demoMode) {
  app.log.warn("DEMO_MODE is ON: the X-Demo-User header is accepted as the logged-in user. Use fake data only.");
}
try {
  await app.listen({ port: config.port, host: "127.0.0.1" });
  await app.register(reportRoutes, { prefix: "/api/reports", reportService });
} catch (error) {
  app.log.error(error);
  await db.destroy();
  process.exit(1);
}
