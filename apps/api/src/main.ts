// Author(s): Sophia Koshy & Kaitlyn Clevidence
// Start date: 2026-11-06
// Last updated: 2026-11-28
// P5: MVP 
// Purpose: entry point to connect the real database repository to the Fastify app

import { config } from "./config/index.js";
import { createDb } from "./db/index.js";
import { createChartRepository } from "./repositories/ChartRepository.js";
import { createPatientRepository } from "./repositories/PatientRepository.js";
import { createTraumaCauseRepository } from "./repositories/TraumaCauseRepository.js";
import { createUserRepository } from "./repositories/UserRepository.js";
import { createChartService } from "./services/ChartService.js";
import { buildApp } from "./http/app.js";

const db = createDb(config.db);
const charts = createChartRepository(db);
const patients = createPatientRepository(db);
const users = createUserRepository(db);
const traumaCauses = createTraumaCauseRepository(db);
const chartService = createChartService({ charts, patients, users, traumaCauses });

const app = buildApp(
  { charts, patients },
  { chartService, charts, users, traumaCauses, demoMode: config.demoMode }
);
if (config.demoMode) {
  app.log.warn("DEMO_MODE is ON: the X-Demo-User header is accepted as the logged-in user. Use fake data only.");
}
try {
  await app.listen({ port: config.port, host: "127.0.0.1" });
} catch (error) {
  app.log.error(error);
  await db.destroy();
  process.exit(1);
}
