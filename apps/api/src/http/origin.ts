// Author(s): Kaitlyn Clevidence
// Started: 12-08-2026
// P5: MVP
// Purpose: reads where a request came from (IP address and browser) for the
// audit log. Routes call this and hand the result to the service, so services
// never see the HTTP request.

import type { FastifyRequest } from "fastify";
import type { AuditOrigin } from "../repositories/auditWriter.js";

export function originOf(request: FastifyRequest): AuditOrigin {
  const userAgent = request.headers["user-agent"];
  return {
    ip_address: request.ip,
    ...(userAgent !== undefined && { user_agent: userAgent }),
  };
}
