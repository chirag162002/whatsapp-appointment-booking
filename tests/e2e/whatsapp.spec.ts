import { expect, test } from "@playwright/test";
import { randomInt } from "node:crypto";
import { fitsTheScreen, PASSWORD, readyClinic } from "./helpers";

test("a patient books in the simulator and asks for staff", async ({ page, browser }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(await readyClinic());
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

  await page.goto("/dev/simulator");
  const phone = `919${randomInt(10 ** 8, 10 ** 9)}`;
  await page.getByLabel("Patient phone").fill(phone);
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
  await tap("Confirm");
  await expect(chat).toContainText("Your appointment is booked.");
  await fitsTheScreen(page);
  await page.screenshot({ path: test.info().outputPath("chat.png"), fullPage: true });

  await say("human");
  await expect(chat).toContainText("Our staff will reply here");

  await page.goto("/");
  const waiting = page.getByRole("region", { name: "Waiting for staff" });
  await expect(waiting).toContainText(`+${phone}`);
  await fitsTheScreen(page);
  await waiting.getByRole("button", { name: "Hand back" }).click();
  await expect(waiting).toBeHidden();

  await page.goto("/settings/whatsapp");
  await expect(page.getByText("Messages are not being sent.")).toBeVisible();
  await fitsTheScreen(page);

  // Patients have no account.
  const visitor = await browser.newPage();
  await visitor.goto(link);
  await expect(visitor.getByRole("heading", { name: /Privacy notice/ })).toBeVisible();
  await visitor.close();
});
