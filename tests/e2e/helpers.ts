import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { enrol, totp } from "../../supabase/tests/totp";

export const PASSWORD = "test-password-123";
/** The first sign-in of a platform admin: set up the authenticator app. */
export async function setUpSecondStep(page: Page) {
  await expect(page).toHaveURL(/\/mfa$/);
  await page.getByRole("button", { name: "Set up" }).click();
  const secret = await page.getByTestId("totp-secret").innerText();
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Verify" }).click();
  return secret;
}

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

export async function platformAdmin() {
  const user = await createUser();
  await admin.from("platform_admins").insert({ user_id: user.id }).throwOnError();
  return user;
}

export async function createClinicOwner() {
  const platform = await platformAdmin();
  const session = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, options);
  await session.auth.signInWithPassword({ email: platform.email, password: PASSWORD });
  await enrol(session.auth.mfa);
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
  return { email: owner.email, clinicId: clinic.data as string, clinicName: name };
}

const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** A clinic with one doctor sitting all of today, so the test works at any hour. */
export async function readyClinic() {
  const owner = await createClinicOwner();
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    options,
  );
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

export const fitsTheScreen = async (page: Page) => {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, page.url()).toBeLessThanOrEqual(0);
};
