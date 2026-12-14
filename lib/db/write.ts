import "server-only";

import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";

import { getDatabaseUrl } from "@/lib/env";
import * as schema from "@/lib/db/schema";

function createWriteDatabase() {
  const pool = new Pool({
    connectionString: getDatabaseUrl(),
    max: 2,
  });
  return drizzle({ client: pool, schema });
}

type WriteDatabase = ReturnType<typeof createWriteDatabase>;

let cached: WriteDatabase | undefined;

export function getWriteDb(): WriteDatabase {
  cached ??= createWriteDatabase();
  return cached;
}

/**
 * Test/harness seam: closes the cached pool so an integration suite can end the
 * process cleanly. Never called from application code.
 */
export async function closeWriteDb(): Promise<void> {
  if (!cached) return;
  const db = cached;
  cached = undefined;
  await db.$client.end();
}
