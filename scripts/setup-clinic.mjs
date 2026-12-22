// Usage: npm run clinic:setup -- you@example.com "Clinic name" 9876543210
// Creates the clinic and its one login, and prints a link to set the password.
// Run it again to get a new link when the password is forgotten.
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const [email, name, phone] = process.argv.slice(2).map((v) => v.trim());
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, SUPABASE_DB_URL: dbUrl, APP_URL: appUrl } =
  process.env;
if (!email || !url || !key || !dbUrl || !appUrl) {
  console.error('Usage: npm run clinic:setup -- <email> "<clinic name>" <phone>  (needs .env.local)');
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false } });
let type = "invite";
let link = await admin.auth.admin.generateLink({ type, email: email.toLowerCase() });
if (link.error?.code === "email_exists") {
  type = "recovery";
  link = await admin.auth.admin.generateLink({ type, email: email.toLowerCase() });
}
if (link.error) throw link.error;
const user = link.data.user.id;

const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
const existing = await db.query("select 1 from public.memberships where user_id = $1 and active", [user]);
if (!existing.rowCount) {
  if (!name || !phone) {
    console.error("A new clinic needs a name and the phone number patients call.");
    process.exit(1);
  }
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "clinic";
  await db.query("begin");
  const made = await db.query("insert into public.clinics (name, slug) values ($1, $2) returning id", [name, slug]);
  const clinic = made.rows[0].id;
  await db.query("insert into public.memberships (clinic_id, user_id, role) values ($1, $2, 'owner')", [clinic, user]);
  await db.query("insert into public.branches (clinic_id, name, phone) values ($1, $2, $3)", [clinic, name, phone]);
  await db.query("commit");
}
await db.end();

console.log("Open this link once to set the password:");
console.log(`${appUrl}/invite#token_hash=${link.data.properties.hashed_token}&type=${type}`);
