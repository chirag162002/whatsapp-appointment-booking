// Writes .env.local from the running local Supabase. Keeps lines you added.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const out = execSync("npx supabase status -o json", { encoding: "utf8" });
const status = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));

const values = {
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: status.SECRET_KEY,
  SUPABASE_DB_URL: status.DB_URL,
  APP_URL: "http://127.0.0.1:3000",
};

const kept = existsSync(".env.local")
  ? readFileSync(".env.local", "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !(line.split("=")[0] in values))
  : [];

// Made once and kept: changing them would make stored tokens unreadable.
const secret = () => randomBytes(32).toString("base64");
const generated = {
  WHATSAPP_MODE: "simulator",
  ENCRYPTION_KEYS: `1:${secret()}`,
  JOBS_SECRET: randomBytes(24).toString("hex"),
  FLOW_TOKEN_SECRET: randomBytes(32).toString("hex"),
  META_APP_SECRET: randomBytes(16).toString("hex"),
  META_VERIFY_TOKEN: randomBytes(16).toString("hex"),
};
for (const [name, value] of Object.entries(generated)) {
  if (!kept.some((line) => line.startsWith(`${name}=`))) kept.push(`${name}=${value}`);
}

const lines = Object.entries(values).map(([name, value]) => `${name}=${value}`);
writeFileSync(".env.local", [...lines, ...kept].join("\n") + "\n");
console.log(".env.local written");
