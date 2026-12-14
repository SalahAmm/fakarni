import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Vendored coss UI source. We do not edit it and its upstream lint
    // suppressions are not configured for this project.
    "components/ui/**",
    // Vendored agent skills (committed tooling, not app code).
    ".agents/**",
    "hooks/**",
    "lib/composer-*.ts",
    "public/sw.js",
    "scripts/**",
  ]),
]);

export default eslintConfig;
