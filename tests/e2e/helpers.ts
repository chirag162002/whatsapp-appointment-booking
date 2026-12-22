import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Client } from "pg";

export const PASSWORD = "test-password-123";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!url.startsWith("http://127.0.0.1")) throw new Error("E2E tests run on local Supabase only.");
const options = { auth: { persistSession: false } };
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, options);

/** A clinic with its one owner login and an address, as the setup command makes it. */
export async function createClinicOwner() {
  const email = `${randomUUID()}@example.test`;
  const user = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  if (user.error) throw user.error;
  const name = `Clinic ${randomUUID().slice(0, 8)}`;
  const db = new Client({ connectionString: process.env.SUPABASE_DB_URL });
  await db.connect();
  try {
    const clinic = await db.query("insert into public.clinics (name, slug) values ($1, $2) returning id", [
      name,
      name.toLowerCase().replace(" ", "-"),
    ]);
    const clinicId = clinic.rows[0].id as string;
    await db.query("insert into public.memberships (clinic_id, user_id, role) values ($1, $2, 'owner')", [
      clinicId,
      user.data.user.id,
    ]);
    return { email, clinicId, clinicName: name };
  } finally {
    await db.end();
  }
}

const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** A clinic with one doctor sitting all of today, so the test works at any hour. */
export async function readyClinic() {
  const owner = await createClinicOwner();
  const db = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, options);
  await db.auth.signInWithPassword({ email: owner.email, password: PASSWORD });
  const clinic_id = owner.clinicId;
  const add = async (table: string, row: object) =>
    (await db.from(table).insert({ clinic_id, ...row }).select().single().throwOnError()).data;
  const branch = await add("branches", { name: "MG Road", phone: "080 4000 1234" });
  const service = await add("services", { name_en: "Consultation", fee_paise: 50000 });
  const doctor = await add("doctors", { display_name: "Dr Meera Rao" });
  await add("doctor_branches", { doctor_id: doctor.id, branch_id: branch.id });
  await add("doctor_services", { doctor_id: doctor.id, service_id: service.id });
  await add("schedules", {
    doctor_id: doctor.id,
    branch_id: branch.id,
    weekday: new Date(`${today}T00:00:00Z`).getUTCDay(),
    start_time: "00:00",
    end_time: "23:59",
    slot_min: 5,
  });
  return owner.email;
}

export async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
}

export const fitsTheScreen = async (page: Page) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, page.url()).toBeLessThanOrEqual(0);
};
