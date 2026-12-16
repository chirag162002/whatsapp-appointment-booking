import { expect, test } from "@playwright/test";
import { createClinicOwner, fitsTheScreen, PASSWORD, setUpSecondStep } from "./helpers";
import { totp } from "../../supabase/tests/totp";

test("an owner turns on two-step sign-in and handles a privacy request", async ({ page }) => {
  // The browser reports anything the content security policy stops.
  const blocked: string[] = [];
  page.on("console", (m) => {
    if (m.text().includes("Content Security Policy")) blocked.push(m.text());
  });
  const owner = await createClinicOwner();
  const signIn = async () => {
    await page.goto("/login");
    await page.getByLabel("Email").fill(owner.email);
    await page.getByLabel("Password").fill(PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
  };
  // On a phone the links are behind the menu button.
  const openMenu = async () => {
    const menu = page.getByRole("button", { name: "Menu" });
    if (await menu.isVisible()) await menu.click();
  };
  await signIn();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

  await openMenu();
  await page.getByText("Settings", { exact: true }).filter({ visible: true }).click();
  await page.getByRole("link", { name: "Two-step sign-in" }).click();
  const secret = await setUpSecondStep(page);
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

  // Next time, the password is not enough.
  await page.getByRole("button", { name: "Your account" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await signIn();
  await expect(page).toHaveURL(/\/mfa$/);
  await page.goto("/patients");
  await expect(page).toHaveURL(/\/mfa$/);
  await fitsTheScreen(page);
  await page.getByLabel("6-digit code").fill(totp(secret));
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

  await page.goto("/patients");
  await page.getByText("Add a patient").click();
  await page.getByLabel("Patient name").fill("Nadia");
  await page.getByLabel("Mobile number").fill(`98${Date.now().toString().slice(-8)}`);
  await page.getByRole("button", { name: "Add patient" }).click();
  await expect(page.getByRole("heading", { name: "Nadia" })).toBeVisible();
  await page.getByText("Privacy request", { exact: true }).click();
  await page.getByLabel("Kind of request").selectOption("deletion");
  await page.getByRole("button", { name: "Record request" }).click();
  await expect(page.getByText("Request recorded.")).toBeVisible();

  await page.goto("/settings/privacy");
  await expect(page.getByText("Nadia")).toBeVisible();
  await page.getByText("Erase", { exact: true }).click();
  await page.getByLabel("Erase this person's data").check();
  await page.getByRole("button", { name: "Erase now" }).click();
  await expect(page.getByText("Erased · no phone")).toBeVisible();
  await fitsTheScreen(page);
  expect(blocked).toEqual([]);
});
