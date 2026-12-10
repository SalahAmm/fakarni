import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const webpush = require("web-push");

const root = path.resolve(process.cwd());
const envPath = path.join(root, ".env.local");
const existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "";
const lines = existing.split(/\r?\n/);
const current = new Map();
for (const line of lines) {
  const match = /^([A-Z0-9_]+)=(.*)$/.exec(line);
  if (match) current.set(match[1], match[2].replace(/^"|"$/g, ""));
}

function requireValue(key) {
  const value = current.get(key);
  if (!value) throw new Error(`Missing ${key} in .env.local`);
  return value;
}

function withDatabase(url, name) {
  const parsed = new URL(url);
  parsed.pathname = `/${name}`;
  return parsed.toString();
}

const databaseUrl = requireValue("DATABASE_URL");
const databaseUrlUnpooled = requireValue("DATABASE_URL_UNPOOLED");
const sessionSecret = current.get("SESSION_SECRET") || crypto.randomBytes(48).toString("base64url");
const cronSecret = current.get("CRON_SECRET") || crypto.randomBytes(48).toString("base64url");
const setupKey = current.get("SETUP_KEY") || crypto.randomBytes(32).toString("base64url");
let vapidPublic = current.get("NEXT_PUBLIC_VAPID_PUBLIC_KEY");
let vapidPrivate = current.get("VAPID_PRIVATE_KEY");
if (!vapidPublic || !vapidPrivate) {
  const keys = webpush.generateVAPIDKeys();
  vapidPublic = keys.publicKey;
  vapidPrivate = keys.privateKey;
}

const devUrl = withDatabase(databaseUrl, "fakarni_dev");
const devUrlUnpooled = withDatabase(databaseUrlUnpooled, "fakarni_dev");
const testUrl = withDatabase(databaseUrl, "fakarni_test");
const testUrlUnpooled = withDatabase(databaseUrlUnpooled, "fakarni_test");

const vendorLines = lines.filter((line) => {
  const match = /^([A-Z0-9_]+)=/.exec(line);
  if (!match) return false;
  const key = match[1];
  return ![
    "DATABASE_URL",
    "DATABASE_URL_UNPOOLED",
    "SESSION_SECRET",
    "CRON_SECRET",
    "SETUP_KEY",
    "NEXT_PUBLIC_APP_URL",
    "NEXT_PUBLIC_VAPID_PUBLIC_KEY",
    "VAPID_PRIVATE_KEY",
    "VAPID_SUBJECT",
    "SHOP_TIMEZONE",
  ].includes(key);
});

const localLines = [
  ...vendorLines,
  `DATABASE_URL=${devUrl}`,
  `DATABASE_URL_UNPOOLED=${devUrlUnpooled}`,
  `SESSION_SECRET=${sessionSecret}`,
  `CRON_SECRET=${cronSecret}`,
  `SETUP_KEY=${setupKey}`,
  "NEXT_PUBLIC_APP_URL=http://localhost:3000",
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY=${vapidPublic}`,
  `VAPID_PRIVATE_KEY=${vapidPrivate}`,
  "VAPID_SUBJECT=https://mylife-mattress.vercel.app",
  "SHOP_TIMEZONE=Africa/Algiers",
];
fs.writeFileSync(envPath, `${localLines.join("\n")}\n`, "utf8");

const drizzleEnv = [
  `DATABASE_URL=${devUrlUnpooled}`,
  `DATABASE_URL_UNPOOLED=${devUrlUnpooled}`,
  `TEST_DATABASE_URL=${testUrlUnpooled}`,
  `DATABASE_URL_TEST=${testUrlUnpooled}`,
];
fs.writeFileSync(path.join(root, ".env"), `${drizzleEnv.join("\n")}\n`, "utf8");

fs.writeFileSync(
  path.join(root, ".env.test"),
  [
    `DATABASE_URL=${testUrl}`,
    `DATABASE_URL_UNPOOLED=${testUrlUnpooled}`,
    `TEST_DATABASE_URL=${testUrlUnpooled}`,
    `SESSION_SECRET=${sessionSecret}`,
    `CRON_SECRET=${cronSecret}`,
    "SHOP_TIMEZONE=Africa/Algiers",
    "NEXT_PUBLIC_APP_URL=http://localhost:3000",
  ].join("\n") + "\n",
  "utf8",
);

console.log(
  JSON.stringify(
    {
      written: [".env.local", ".env", ".env.test"],
      sessionSecretLength: sessionSecret.length,
      cronSecretLength: cronSecret.length,
      setupKeyLength: setupKey.length,
      vapidPublicLength: vapidPublic.length,
      vapidSubject: "https://mylife-mattress.vercel.app",
    },
    null,
    2,
  ),
);
