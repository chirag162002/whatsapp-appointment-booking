import { expect, test } from "@playwright/test";
import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fitsTheScreen, readyClinic, signIn } from "./helpers";

test("desk books a walk-in and marks them done", async ({ page }) => {
  await signIn(page, await readyClinic());

  await page.goto("/book?walkin=true");
  await page.getByLabel("Patient name").fill("Asha Verma");
  await page.getByLabel("Mobile number").fill("98765 43210");
  await page.getByLabel(/Agreed to appointment messages/).check();
  await page.getByRole("button", { name: "Add patient" }).click();
  await expect(page.getByText("Asha Verma · +919876543210")).toBeVisible();
  // Still a walk-in after adding the patient, with the next free time picked.
  await expect(page.getByLabel("Walk-in (here now)")).toBeChecked();
  await expect(page.getByRole("radio").first()).toBeChecked();
  await fitsTheScreen(page);
  await page.getByRole("button", { name: "Book", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Appointment" })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("status", { name: "Connection" })).toHaveText("Live");
  const arrived = page.getByRole("region", { name: "Arrived" });
  await arrived.getByRole("button", { name: "Done: Asha Verma" }).click();
  await expect(page.getByRole("region", { name: "Finished" })).toContainText("Asha Verma");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(arrived).toContainText("Asha Verma");
  await fitsTheScreen(page);

  await page.getByRole("link", { name: "Week", exact: true }).click();
  const grid = page.getByRole("region", { name: "Week" });
  await expect(grid.getByRole("link", { name: /Asha Verma/ })).toBeVisible();
  await fitsTheScreen(page);

  await page.goto("/patients?q=asha");
  await page.getByRole("link", { name: "Asha Verma" }).click();
  await expect(page.getByText("Appointment messages: agreed")).toBeVisible();
  await fitsTheScreen(page);

  // The patient asks for their data, then to be forgotten.
  await page.getByText("Patient data requests").click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download their data" }).click();
  expect(await readFile(await (await download).path(), "utf8")).toContain("Asha Verma");
  await page.getByRole("checkbox", { name: /cannot be undone/ }).check();
  await page.getByRole("button", { name: "Erase their data" }).click();
  await expect(page).toHaveURL(/\/patients$/);
  await expect(page.getByRole("main")).not.toContainText("Asha Verma");
});

test("a patient books on WhatsApp and the clinic sees it", async ({ page, browser }) => {
  await signIn(page, await readyClinic());

  await page.goto("/dev/simulator");
  await page.getByLabel("Patient phone").fill(`919${randomInt(10 ** 8, 10 ** 9)}`);
  const chat = page.getByRole("list", { name: "Chat" });
  const say = async (text: string) => {
    await page.getByLabel("Message").fill(text);
    await page.getByRole("button", { name: "Send", exact: true }).click();
  };
  const tap = (name: string | RegExp) => chat.getByRole("button", { name }).first().click();

  await say("Hi");
  await tap("English");
  await expect(chat).toContainText("Privacy notice:");
  const link = (await chat.textContent())!.match(/http\S+\/privacy\?lang=en/)![0];
  await tap("Agree");
  await tap("Book");
  await say("Kavita");
  await tap("Adult");
  await tap("It is me");
  await expect(chat).toContainText("Choose a date.");
  // The second date, so the time of day does not matter.
  await chat.getByRole("button").nth(1).click();
  await expect(chat).toContainText("Choose a time");
  await chat.getByRole("button").first().click();
  await expect(chat).toContainText("Please confirm:");
  const day = await chat.textContent();
  await tap("Confirm");
  await expect(chat).toContainText("Your appointment is booked.");
  expect(day).toContain("Kavita");
  await fitsTheScreen(page);

  await say("human");
  await expect(chat).toContainText("Please call the clinic: 080 4000 1234");

  await page.goto("/patients?q=kavita");
  await page.getByRole("link", { name: "Kavita" }).click();
  await expect(page.getByRole("main")).toContainText("Booked");

  await page.goto("/settings/whatsapp");
  await expect(page.getByText("Messages are not being sent.")).toBeVisible();
  await fitsTheScreen(page);

  // Patients have no account.
  const visitor = await browser.newPage();
  await visitor.goto(link);
  await expect(visitor.getByRole("heading", { name: /Privacy notice/ })).toBeVisible();
  await visitor.getByRole("link", { name: "Booking terms" }).click();
  await expect(visitor.getByRole("heading", { name: /Booking terms/ })).toBeVisible();
  await visitor.close();
});
