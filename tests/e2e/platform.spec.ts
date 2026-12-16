import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createClinicOwner, fitsTheScreen, PASSWORD, platformAdmin, setUpSecondStep } from "./helpers";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("platform admin bills a clinic and checks usage and health; the owner reads reports", async ({ page, browser }) => {
  const clinic = await createClinicOwner();
  await signIn(page, (await platformAdmin()).email);
  await setUpSecondStep(page);
  await expect(page).toHaveURL(/\/platform$/);

  await page.getByRole("link", { name: "Billing" }).click();
  const plan = `Plan ${randomUUID().slice(0, 8)}`;
  await page.getByLabel("Plan name").fill(plan);
  await page.getByLabel("Price in rupees").fill("999");
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(page.getByText(`${plan}: ₹999.00 monthly`)).toBeVisible();

  await page.goto(`/platform/clinics/${clinic.clinicId}`);
  const billing = page.getByRole("region", { name: "Billing" });
  await billing.getByLabel("Plan").selectOption({ label: `${plan}: ₹999.00 monthly` });
  await billing.getByRole("button", { name: "Set plan" }).click();
  await expect(billing).toContainText(`Plan: ${plan}`);
  await billing.getByText("New invoice").click();
  await billing.getByLabel("Period from").fill("2027-01-01");
  await billing.getByLabel("Period to").fill("2027-01-31");
  await billing.getByLabel("Due on").fill("2020-01-01");
  await billing.getByRole("button", { name: "Create invoice" }).click();
  await expect(billing).toContainText("Overdue");
  await fitsTheScreen(page);
  await billing.getByText("Close invoice").click();
  await billing.getByLabel("This cannot be undone").check();
  await billing.getByRole("button", { name: "Save invoice" }).click();
  await expect(billing).toContainText("paid · due");

  await page.getByRole("link", { name: "Usage" }).click();
  await expect(page.getByRole("heading", { name: "Usage" })).toBeVisible();
  await fitsTheScreen(page);
  await page.getByRole("link", { name: "Health" }).click();
  await expect(page.getByText("Scheduled jobs, last run")).toBeVisible();
  await fitsTheScreen(page);
  await page.getByRole("link", { name: "Clinics" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: clinic.clinicName })).toContainText(plan);
  await fitsTheScreen(page);

  const owner = await (await browser.newContext({ viewport: page.viewportSize() })).newPage();
  await signIn(owner, clinic.email);
  await expect(owner.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await owner.goto("/reports");
  await expect(owner.getByRole("region", { name: "Visits" })).toContainText("Bookings");
  await expect(owner.getByRole("region", { name: "Money" })).toContainText("₹0.00");
  await fitsTheScreen(owner);
  await owner.screenshot({ path: test.info().outputPath("reports.png"), fullPage: true });
  const download = owner.waitForEvent("download");
  await owner.getByRole("link", { name: "Download CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/^report-.*\.csv$/);
});
