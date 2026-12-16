// Regenerates database types from the local database.
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const types = execSync("npx supabase gen types typescript --local --schema public", {
  encoding: "utf8",
  maxBuffer: 20 * 1024 * 1024,
});
writeFileSync("src/lib/db/types.ts", types);
console.log("src/lib/db/types.ts written");
