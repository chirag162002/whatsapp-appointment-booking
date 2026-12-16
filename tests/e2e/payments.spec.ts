import { expect, test } from "@playwright/test";
import { randomInt } from "node:crypto";
import { fitsTheScreen, PASSWORD, readyClinic } from "./helpers";

test("a patient pays by link, and staff see it, print a receipt and refund", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(await readyClinic());
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();

  await page.goto("/settings/payments");
  await page.getByRole("button", { name: "Use simulated payments" }).click();
  await expect(page.getByText("Simulated", { exact: true })).toBeVisible();
  await page.getByLabel("Payment needed to confirm a chat booking").check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await fitsTheScreen(page);

  await page.goto("/dev/simulator");
  const phone = `919${randomInt(10 ** 8, 10 ** 9)}`;
  await page.getByLabel("Patient phone").fill(phone);
  const chat = page.getByRole("list", { name: "Chat" });
  const tap = (name: string) => chat.getByRole("button", { name }).first().click();
  const say = async (message: string) => {
    await page.getByLabel("Message").fill(message);
    await page.getByRole("button", { name: "Send", exact: true }).click();
  };
  await say("Hi");
  await tap("English");
  await tap("Agree");
  await tap("Book");
  await expect(chat).toContainText("type the patient's name");
  await say("Kiran");
  await tap("Adult");
  await tap("It is me");
  await expect(chat).toContainText("Choose a date.");
  await chat.getByRole("button").nth(2).click();
  await expect(chat).toContainText("Choose a time");
  await chat.getByRole("button").first().click();
  await tap("Confirm");
  await expect(chat).toContainText("To confirm your booking, pay");

  const href = await chat.getByRole("link", { name: /\/dev\/pay\// }).getAttribute("href");
  await page.goto(new URL(href!).pathname);
  await page.getByRole("button", { name: "Pay now" }).click();
  await expect(page.getByRole("status")).toHaveText("This link is paid.");

  await page.goto("/payments");
  await expect(page.getByRole("link", { name: "Kiran" })).toBeVisible();
  await fitsTheScreen(page);
  await page.getByRole("link", { name: /Receipt \d+/ }).click();
  await expect(page.getByRole("heading", { name: "Receipt" })).toBeVisible();
  await expect(page.getByText("Kiran")).toBeVisible();
  await fitsTheScreen(page);
  await page.screenshot({ path: test.info().outputPath("receipt.png"), fullPage: true });

  await page.goto("/payments");
  await page.getByRole("link", { name: "Kiran" }).click();
  const money = page.getByRole("region", { name: "Payment" });
  await money.locator("summary").click();
  await money.getByLabel("Refund this amount").check();
  await money.getByRole("button", { name: "Refund" }).click();
  // Shows "pending" until the job runner has asked Razorpay.
  await expect(async () => {
    await page.reload();
    await expect(money).toContainText("processed", { timeout: 2000 });
  }).toPass({ timeout: 20_000 });
  await fitsTheScreen(page);
  await page.screenshot({ path: test.info().outputPath("payment.png"), fullPage: true });
});
