// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: reading the audit log (FR11). Only an admin may read it. The route
// checks the audit.view permission, and this service checks the role again, so
// the rule still holds if a route is ever wired up wrongly.

import type {
  AuditEntry,
  AuditFilters,
  AuditPage,
  AuditRepository,
} from "../repositories/AuditRepository.js";
import type { Role } from "../repositories/UserRepository.js";
import { ForbiddenError } from "./errors.js";

export interface AuditReader {
  role: Role;
}

export interface AuditService {
  // Newest first. Throws ForbiddenError unless the reader is an admin.
  list(reader: AuditReader, filters?: AuditFilters, page?: AuditPage): Promise<AuditEntry[]>;
}

export function createAuditService(audit: Pick<AuditRepository, "query">): AuditService {
  return {
    async list(reader, filters, page) {
      if (reader.role !== "admin") {
        throw new ForbiddenError("Only an admin can read the audit log");
      }
      return audit.query(filters, page);
    },
  };
}
