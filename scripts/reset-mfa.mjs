// Usage: npm run admin:reset-mfa -- person@example.com
// For someone who has lost their authenticator app. Check who is asking first.
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.trim().toLowerCase();
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
if (!email || !url || !key) {
  console.error("Usage: npm run admin:reset-mfa -- <email>  (needs .env.local)");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false } });
const { data: profile, error } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
if (error) throw error;
if (!profile) throw new Error("No account with that email.");

const listed = await admin.auth.admin.mfa.listFactors({ userId: profile.id });
if (listed.error) throw listed.error;
for (const factor of listed.data.factors) {
  const removed = await admin.auth.admin.mfa.deleteFactor({ id: factor.id, userId: profile.id });
  if (removed.error) throw removed.error;
}
console.log(`Removed ${listed.data.factors.length} authenticator(s). They can sign in with their password.`);
