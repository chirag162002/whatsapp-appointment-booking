import { expect, test } from "@playwright/test";
import { randomInt } from "node:crypto";
import { addDays, todayIst } from "../../src/lib/time";
import { fitsTheScreen, PASSWORD, readyClinic } from "./helpers";

test("staff answer a chat, cancel a visit, set a follow-up and send news", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(await readyClinic());
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

  // A patient books by chat.
  await page.goto("/dev/simulator");
  const phone = `919${randomInt(10 ** 8, 10 ** 9)}`;
  await page.getByLabel("Patient phone").fill(phone);
  const chat = page.getByRole("list", { name: "Chat" });
  const tap = (name: string) => chat.getByRole("button", { name }).first().click();
  await page.getByLabel("Message").fill("Hi");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await tap("English");
  await tap("Agree");
  await tap("Book");
  await expect(chat).toContainText("type the patient's name");
  await page.getByLabel("Message").fill("Farida");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await tap("Adult");
  await tap("It is me");
  await expect(chat).toContainText("Choose a date.");
  await chat.getByRole("button").nth(2).click();
  await expect(chat).toContainText("Choose a time");
  await chat.getByRole("button").first().click();
  await tap("Confirm");
  await expect(chat).toContainText("Your appointment is booked.");

  // Staff reply from the inbox.
  await page.goto("/inbox");
  await expect(page.getByRole("link", { name: /Farida/ })).toContainText("Unread");
  await fitsTheScreen(page);
  await page.getByRole("link", { name: /Farida/ }).click();
  await page.getByLabel("Reply").fill("Please come ten minutes early.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const messages = page.getByRole("list", { name: "Messages" });
  await expect(messages).toContainText("Please come ten minutes early.");
  await expect(page.getByText("Staff are handling this chat.")).toBeVisible();
  await fitsTheScreen(page);
  await page.screenshot({ path: test.info().outputPath("inbox.png"), fullPage: true });
  await page.getByRole("button", { name: "Hand back to bot" }).click();
  await expect(page.getByText("The bot is answering.")).toBeVisible();

  // The desk cancels, and the patient is told.
  await page.goto("/patients?q=Farida");
  await page.getByRole("link", { name: "Farida" }).click();
  await expect(page.getByRole("heading", { name: "Farida" })).toBeVisible();
  const profile = page.url();
  await page.locator('a[href^="/appointments/"]').first().click();
  await page.getByLabel("Sure?").check();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("definition").filter({ hasText: "Cancelled" })).toBeVisible();

  await expect(async () => {
    await page.goto("/dev/simulator");
    await page.getByLabel("Patient phone").fill(phone);
    await page.getByRole("button", { name: "Load chat" }).click();
    await expect(chat).toContainText("has been cancelled", { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await tap("Book again");
  await expect(chat).toContainText("Farida");

  // A follow-up and marketing consent from the patient's page.
  await page.goto(profile);
  await page.getByLabel("Remind on").fill(addDays(todayIst(), 30));
  await page.getByRole("button", { name: "Schedule reminder" }).click();
  await expect(page.getByText("Reminder scheduled.")).toBeVisible();
  await page.getByRole("button", { name: "Record agreement" }).first().click();
  await expect(page.getByText("Offers and news: agreed")).toBeVisible();
  await fitsTheScreen(page);

  await page.goto("/follow-ups");
  await expect(page.getByText(/Farida.*Scheduled/)).toBeVisible();
  await fitsTheScreen(page);

  await page.goto("/broadcasts");
  await expect(page.getByText("person has agreed")).toBeVisible();
  await page.getByLabel("Message").fill("We are open on Sundays.");
  await page.getByLabel("I have checked").check();
  await page.getByRole("button", { name: "Send to everyone who agreed" }).click();
  await expect(page.getByText(/1 chosen/)).toBeVisible();
  await fitsTheScreen(page);

  await page.goto("/settings/notifications");
  await page.getByLabel("Remind 2 hours before").uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await fitsTheScreen(page);

  await page.goto("/messages/failed");
  await expect(page.getByRole("heading", { name: "Messages that did not arrive" })).toBeVisible();
  await fitsTheScreen(page);
});
