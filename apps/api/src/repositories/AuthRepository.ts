// Author: Kaitlyn Clevidence
// Start date: 2026-11-07
// Last updated: 2026-11-28
// Purpose: Repository for handling authentication-related database operations.

import { sql, type Kysely } from "kysely";
import type { Database, Role } from "../db/types.js";

export class AuthRepository {
  // Example method to get a user by ID
  async getUserById(userId: number) {
    return .users.findUnique({
      where: { user_id: userId },
    });
  }
}
