import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import type { Database } from "@/lib/db/types";
import { enrol } from "./totp";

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
  const client = await signIn(user.email);
  await enrol(client.auth.mfa);
  return { ...user, client };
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

async function insert<T extends object>(query: string, params: unknown[]) {
  const [row] = await sql<T>(query, params);
  return row!;
}

/** A clinic with one doctor at one branch, one service and one patient. */
export async function setUpClinic(platform: Admin) {
  const clinic = await createClinic(platform);
  const owner = await addStaff(platform.id, clinic, "owner");
  const id = async (query: string, params: unknown[]) =>
    (await insert<{ id: string }>(query, params)).id;

  const branch = await id(
    "insert into public.branches (clinic_id, name) values ($1, 'Main') returning id",
    [clinic],
  );
  const doctor = await id(
    "insert into public.doctors (clinic_id, display_name) values ($1, 'Dr Rao') returning id",
    [clinic],
  );
  const service = await id(
    "insert into public.services (clinic_id, name_en, fee_paise) values ($1, 'Consultation', 30000) returning id",
    [clinic],
  );
  await sql("insert into public.doctor_branches values ($1, $2, $3)", [clinic, doctor, branch]);
  await sql("insert into public.doctor_services values ($1, $2, $3, null)", [clinic, doctor, service]);
  const contact = await id(
    "insert into public.contacts (clinic_id, phone) values ($1, '+919800000001') returning id",
    [clinic],
  );
  const patient = await id(
    "insert into public.patients (clinic_id, contact_id, name) values ($1, $2, 'Asha') returning id",
    [clinic, contact],
  );
  return { clinic, owner, branch, doctor, service, patient };
}
