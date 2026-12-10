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
