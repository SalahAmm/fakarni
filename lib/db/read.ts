import "server-only";

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";

import { getDatabaseUrl } from "@/lib/env";
import * as schema from "@/lib/db/schema";

function createReadDatabase() {
  const sql = neon(getDatabaseUrl());
  return drizzle({ client: sql, schema });
}

type ReadDatabase = ReturnType<typeof createReadDatabase>;

let cached: ReadDatabase | undefined;

export function getReadDb(): ReadDatabase {
  cached ??= createReadDatabase();
  return cached;
}
