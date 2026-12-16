import { expect, test } from "@playwright/test";
import { createClinicOwner, PASSWORD } from "./helpers";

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
  await page.getByLabel("Email").fill((await createClinicOwner()).email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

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
