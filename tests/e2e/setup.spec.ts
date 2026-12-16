import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";

const PASSWORD = "test-password-123";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!url.startsWith("http://127.0.0.1")) throw new Error("E2E tests run on local Supabase only.");
const options = { auth: { persistSession: false } };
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

async function createClinicOwner() {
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
  return owner.email;
}

// A week ahead, in India.
const date = new Date(Date.now() + 7 * 86_400_000).toLocaleDateString("en-CA", {
  timeZone: "Asia/Kolkata",
});
const weekday = new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
  weekday: "short",
  timeZone: "UTC",
});

test("owner sets up a clinic and sees the right slots", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(await createClinicOwner());
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();

  await page.goto("/onboarding");
  await expect(page.getByText("To do")).toHaveCount(4);

  await page.goto("/settings/branches");
  await page.getByLabel("Branch name").fill("MG Road");
  await page.getByRole("button", { name: "Add branch" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");

  await page.goto("/settings/services");
  await page.getByLabel("Service name").fill("Consultation");
  // A refused save keeps what was typed.
  await page.getByLabel("Fee in rupees").fill("abc");
  await page.getByRole("button", { name: "Add service" }).click();
  await expect(page.getByRole("status")).toContainText("fee in rupees");
  await expect(page.getByLabel("Service name")).toHaveValue("Consultation");
  await page.getByLabel("Fee in rupees").fill("500");
  await page.getByRole("button", { name: "Add service" }).click();
  await expect(page.getByText("Consultation, ₹500.00")).toBeVisible();

  await page.goto("/settings/doctors");
  await page.getByLabel("Doctor's name").fill("Dr Meera Rao");
  await page.getByRole("button", { name: "Add doctor" }).click();
  await expect(page.locator("summary", { hasText: "Dr Meera Rao" })).toBeVisible();

  await page.goto("/settings/schedules");
  const addHours = page.locator("section", { hasText: "Add hours" });
  await addHours.getByLabel(weekday).check();
  await addHours.getByLabel("Start").fill("09:00");
  await addHours.getByLabel("End").fill("10:00");
  await addHours.getByLabel("Slot minutes").fill("20");
  await addHours.getByRole("button", { name: "Add hours" }).click();
  await expect(addHours.getByRole("status")).toHaveText("Hours added.");
  // The same hours again overlap.
  await addHours.getByRole("button", { name: "Add hours" }).click();
  await expect(addHours.getByRole("status")).toContainText("overlap");

  await page.goto("/onboarding");
  await expect(page.getByText("Ready to take bookings.")).toBeVisible();

  await page.goto(`/settings/schedules?date=${date}`);
  const slots = page.getByRole("list", { name: "Slots" }).getByRole("listitem");
  await expect(slots).toHaveCount(3);

  const leave = page.locator("section", { hasText: "Leave and holidays" });
  await leave.getByLabel("First day").fill(date);
  await leave.getByLabel("Last day").fill(date);
  await leave.getByRole("button", { name: "Add time off" }).click();
  await expect(leave.getByRole("status")).toHaveText("Added.");
  await expect(slots).toHaveCount(0);

  // No sideways scrolling on a phone.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
