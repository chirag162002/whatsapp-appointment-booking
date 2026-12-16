import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import type { Database } from "@/lib/db/types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const secretKey = process.env.SUPABASE_SECRET_KEY!;

// These tests write data, so they only ever run against a local database.
if (!url?.startsWith("http://127.0.0.1")) {
  throw new Error("Database tests need local Supabase. Run: npx supabase start; npm run env:local");
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const PASSWORD = "test-password-123";

export const anon = () => createClient<Database>(url, publishableKey, options);
export const admin = createClient<Database>(url, secretKey, options);

export async function sql<T extends object>(query: string, params: unknown[] = []): Promise<T[]> {
  const client = new Client({ connectionString: process.env.SUPABASE_DB_URL });
  await client.connect();
  try {
    return (await client.query(query, params)).rows as T[];
  } finally {
    await client.end();
  }
}

export const newEmail = () => `${randomUUID()}@example.test`;

export async function createUser() {
  const email = newEmail();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (error) throw error;
  return { id: data.user.id, email };
}

export async function signIn(email: string) {
  const client = anon();
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return client;
}

export async function createPlatformAdmin() {
  const user = await createUser();
  const { error } = await admin.from("platform_admins").insert({ user_id: user.id });
  if (error) throw error;
  return { ...user, client: await signIn(user.email) };
}

type Role = Database["public"]["Enums"]["member_role"];
type Admin = Awaited<ReturnType<typeof createPlatformAdmin>>;

export async function createClinic(platformAdmin: Admin) {
  const slug = `clinic-${randomUUID().slice(0, 8)}`;
  const { data, error } = await platformAdmin.client.rpc("create_clinic", {
    p_name: slug,
    p_slug: slug,
  });
  if (error) throw error;
  return data;
}

export async function addStaff(actorId: string, clinicId: string, role: Role) {
  const user = await createUser();
  const { data, error } = await admin.rpc("add_membership", {
    p_actor: actorId,
    p_clinic: clinicId,
    p_user: user.id,
    p_role: role,
  });
  if (error) throw error;
  return { ...user, membershipId: data, client: await signIn(user.email) };
}
