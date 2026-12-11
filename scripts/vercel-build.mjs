import { execSync } from "node:child_process";

/**
 * Vercel build entrypoint.
 *
 * Production deploys apply pending migrations before the Next build. Preview
 * deploys deliberately skip migrations: they often point at a shared or absent
 * database, and a preview build must never mutate the shop's data.
 *
 * Vercel sets VERCEL_ENV=production|preview|development. Local runs of this
 * script skip migrations too; use `pnpm db:migrate` explicitly.
 */
const environment = process.env.VERCEL_ENV ?? "local";

if (environment === "production") {
  console.log("[vercel-build] applying production migrations");
  execSync("pnpm db:migrate", { stdio: "inherit" });
} else {
  console.log(`[vercel-build] skipping migrations (${environment})`);
}

execSync("pnpm build", { stdio: "inherit" });
