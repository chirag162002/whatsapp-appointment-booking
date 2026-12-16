// Usage: npm run admin:create -- you@example.com
// Creates a platform admin and prints a one-time link to set the password.
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.trim().toLowerCase();
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, APP_URL: appUrl } = process.env;
if (!email || !url || !key || !appUrl) {
  console.error("Usage: npm run admin:create -- <email>  (needs .env.local)");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false } });

let type = "invite";
let link = await admin.auth.admin.generateLink({ type, email });
if (link.error?.code === "email_exists") {
  type = "recovery";
  link = await admin.auth.admin.generateLink({ type, email });
}
if (link.error) throw link.error;

const { error } = await admin.from("platform_admins").insert({ user_id: link.data.user.id });
if (error && error.code !== "23505") throw error;

console.log(`Platform admin ready. Open this link once to set the password:`);
console.log(`${appUrl}/invite#token_hash=${link.data.properties.hashed_token}&type=${type}`);
