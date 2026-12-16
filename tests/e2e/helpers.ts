import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

export const PASSWORD = "test-password-123";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!url.startsWith("http://127.0.0.1")) throw new Error("E2E tests run on local Supabase only.");
export const options = { auth: { persistSession: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, options);

async function createUser() {
  const email = `${randomUUID()}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  return { id: data.user.id, email };
}

export async function createClinicOwner() {
  const platform = await createUser();
  await admin.from("platform_admins").insert({ user_id: platform.id }).throwOnError();
  const session = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, options);
  await session.auth.signInWithPassword({ email: platform.email, password: PASSWORD });
  const name = `Clinic ${randomUUID().slice(0, 8)}`;
  const clinic = await session
    .rpc("create_clinic", { p_name: name, p_slug: name.toLowerCase().replace(" ", "-") })
    .throwOnError();
  const owner = await createUser();
  await admin
    .rpc("add_membership", {
      p_actor: platform.id,
      p_clinic: clinic.data,
      p_user: owner.id,
      p_role: "owner",
    })
    .throwOnError();
  return { email: owner.email, clinicId: clinic.data as string };
}
