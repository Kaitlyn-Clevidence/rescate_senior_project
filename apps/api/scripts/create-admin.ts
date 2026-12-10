// Author(s): Kaitlyn Clevidence
// Started: 12-01-2026
// P5: MVP
// Purpose: creates the first admin. Invites need an admin to exist, so this
// is how the first one gets made. It reuses the normal invite flow: the user
// is created with email and role only, and a single-use setup link is mailed.
// No password is ever typed here or stored by this script. Run from apps/api:
//      npm run create-admin -- you@example.com
// Add --force to create another admin when one can already log in.

import { config } from "../src/config/index.js";
import { createDb } from "../src/db/index.js";
import { createAuthRepository } from "../src/repositories/AuthRepository.js";
import { createUserRepository } from "../src/repositories/UserRepository.js";
import { createAccountService } from "../src/services/AccountService.js";
import { createMailService, createMailTransport } from "../src/services/MailService.js";

// Keep in step with SETUP_LINK_MINUTES in src/main.ts
const SETUP_LINK_MINUTES = 60 * 24;
const RESET_LINK_MINUTES = 60;

const say = (text: string) => process.stdout.write(`${text}\n`);
const complain = (text: string) => process.stderr.write(`${text}\n`);

const args = process.argv.slice(2);
const force = args.includes("--force");
const email = args.find((arg) => !arg.startsWith("--"))?.trim().toLowerCase();

if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  complain("Usage: npm run create-admin -- <email> [--force]");
  process.exit(1);
}

const db = createDb(config.db);

try {
  const auth = createAuthRepository(db);
  if (!force && (await auth.hasLoginAdmin())) {
    complain("An admin can already log in. Pass --force to add another.");
    process.exitCode = 1;
  } else {
    const mail = createMailService(createMailTransport(config.mail), config.mail.from);
    const accounts = createAccountService(createUserRepository(db), mail, {
      appUrl: config.appUrl,
      setupLinkMinutes: SETUP_LINK_MINUTES,
      resetLinkMinutes: RESET_LINK_MINUTES,
    });

    // null: nobody invited the first admin
    const result = await accounts.invite(null, { email, role: "admin", language: "en" });

    if (!result.ok) {
      complain(`${email} already has an account (${result.error}).`);
      process.exitCode = 1;
    } else if (result.resent) {
      say(`${email} was invited before but never finished setup. A new setup link was sent.`);
    } else {
      say(`Admin invited. A setup link was sent to ${email}.`);
    }
  }
} catch (error) {
  complain(`Could not create the admin: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
