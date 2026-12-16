import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { setUpSecondStep } from "./helpers";

const PASSWORD = "test-password-123";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!url.startsWith("http://127.0.0.1")) throw new Error("E2E tests run on local Supabase only.");
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false },
});

async function createPlatformAdmin() {
  const email = `${randomUUID()}@example.test`;
  const user = await admin.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (user.error) throw user.error;
  const added = await admin.from("platform_admins").insert({ user_id: user.data.user.id });
  if (added.error) throw added.error;
  return email;
}

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function addStaff(page: Page, email: string, role: string) {
  const form = page.locator("section", { hasText: "Add a staff member" });
  await form.getByLabel("Name").fill("Test Person");
  await form.getByLabel("Email").fill(email);
  await form.getByLabel("Role").selectOption(role);
  await form.getByRole("button", { name: "Add and get link" }).click();
  return form.getByLabel("One-time link").inputValue();
}

async function acceptInvite(page: Page, link: string) {
  await page.goto(link);
  await page.getByLabel("New password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save and continue" }).click();
}

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/settings/staff");
  await expect(page).toHaveURL(/\/login$/);
});

test("platform admin to owner to receptionist", async ({ page, browser }) => {
  const clinicName = `Clinic ${randomUUID().slice(0, 8)}`;
  const ownerEmail = `${randomUUID()}@example.test`;
  const receptionEmail = `${randomUUID()}@example.test`;

  await signIn(page, await createPlatformAdmin());
  await setUpSecondStep(page);
  await expect(page).toHaveURL(/\/platform$/);
  await page.getByLabel("Clinic name").fill(clinicName);
  await page.getByRole("button", { name: "Create clinic" }).click();
  await expect(page.getByRole("heading", { name: clinicName })).toBeVisible();
  const clinicUrl = page.url();
  const ownerLink = await addStaff(page, ownerEmail, "owner");

  const owner = await (await browser.newContext()).newPage();
  await acceptInvite(owner, ownerLink);
  await expect(owner.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await owner.goto("/settings/staff");
  const receptionLink = await addStaff(owner, receptionEmail, "receptionist");

  const reception = await (await browser.newContext()).newPage();
  await acceptInvite(reception, receptionLink);
  await expect(reception.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await expect(reception.getByRole("link", { name: "Staff" })).toHaveCount(0);
  await reception.goto("/settings/staff");
  await expect(reception).toHaveURL(/\/no-access$/);
  await reception.goto("/platform");
  await expect(reception).toHaveURL(/\/no-access$/);

  // A used link does not work again.
  const stranger = await (await browser.newContext()).newPage();
  await acceptInvite(stranger, receptionLink);
  await expect(stranger.getByRole("status")).toContainText("expired or was already used");

  await owner.goto("/settings/audit");
  await expect(owner.getByText("staff.add").first()).toBeVisible();

  await page.goto(clinicUrl);
  await page.getByRole("button", { name: "Suspend clinic" }).click();
  await expect(page.getByText("Status: suspended")).toBeVisible();
  await owner.goto("/");
  await expect(owner.getByRole("alert").filter({ hasText: "suspended" })).toBeVisible();
});
