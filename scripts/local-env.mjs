// Writes .env.local from the running local Supabase. Keeps lines you added.
import { execSync } from "node:child_process";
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

const lines = Object.entries(values).map(([name, value]) => `${name}=${value}`);
writeFileSync(".env.local", [...lines, ...kept].join("\n") + "\n");
console.log(".env.local written");
