import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fitsTheScreen, PASSWORD, readyClinic } from "./helpers";

test("desk books a walk-in, runs the queue on two screens and exports", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(await readyClinic());
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

  // A second screen, left open on the queue.
  const board = await page.context().newPage();
  await board.goto("/queue");
  await expect(board.getByRole("status", { name: "Connection" })).toHaveText("Live");

  await page.goto("/book");
  await page.getByLabel("Patient name").fill("Asha Verma");
  await page.getByLabel("Mobile number").fill("98765 43210");
  await page.getByLabel(/Agreed to appointment messages/).check();
  await page.getByRole("button", { name: "Add patient" }).click();
  await expect(page.getByText("Asha Verma · +919876543210")).toBeVisible();

  await page.getByLabel("Walk-in (here now)").check();
  await page.getByRole("button", { name: "Show times" }).click();
  await expect(page).toHaveURL(/walkin=true/);
  await expect(page.getByRole("radio").first()).toBeVisible();
  await fitsTheScreen(page);
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Book", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Appointment" })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "Checked in" })).toBeVisible();

  // The other screen shows it without being touched, within the promised 5 seconds.
  const waiting = board.getByRole("region", { name: "Checked in" });
  await expect(waiting.getByText("Asha Verma")).toBeVisible({ timeout: 5000 });
  await waiting.getByRole("button", { name: "Call in" }).click();
  await expect(
    board.getByRole("region", { name: "With doctor" }).getByText("Asha Verma"),
  ).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "With doctor" })).toBeVisible({
    timeout: 5000,
  });
  await fitsTheScreen(board);

  await page.goto("/calendar?view=week");
  await expect(page.getByRole("link", { name: "Asha Verma" })).toBeVisible();
  await fitsTheScreen(page);

  await page.goto("/patients?q=asha");
  await expect(page.getByRole("list", { name: "Patients" })).toContainText("Asha Verma");
  await fitsTheScreen(page);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download all as CSV" }).click();
  const csv = await readFile(await (await download).path(), "utf8");
  expect(csv).toContain('"Asha Verma","\'+919876543210"');

  await page.getByRole("link", { name: "Asha Verma" }).click();
  await expect(page.getByText("Appointment messages: agreed")).toBeVisible();
  await fitsTheScreen(page);
});
