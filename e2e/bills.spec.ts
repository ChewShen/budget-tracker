import { expect, test } from "@playwright/test";
import { monthTotal, ringgit, startDemo } from "./helpers";

test.beforeEach(async ({ page }) => startDemo(page));

test("edit a monthly bill in Settings, then log it from Overview", async ({ page }) => {
  // Overview on 6 Dec: Water is due on the 22nd and not logged yet.
  const bills = page.getByRole("heading", { name: "Monthly bills" }).locator("xpath=ancestor::*[.//ul][1]");
  const water = bills.getByRole("listitem").filter({ hasText: "Water" }).first(); // also listed under the unpaid bills to log
  await expect(water).toContainText("Due 22 Dec");

  // Settings → Monthly bills: a new expected amount and due day.
  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByRole("link", { name: /Monthly bills/ }).click();
  await page.getByRole("button", { name: "Edit bill Water" }).click();
  await page.getByLabel("Expected amount (optional)").fill("88.80");
  await page.getByLabel("Due day (optional)").selectOption("25");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const row = page.getByRole("button", { name: "Edit bill Water" });
  await expect(row).toContainText("RM 88.80");
  await expect(row).toContainText("Due 25th");

  // Overview shows the new due day; logging the unpaid bills adds Water's amount to the month.
  await page.getByRole("link", { name: "Overview" }).click();
  await expect(water).toContainText("Due 25 Dec");
  const before = ringgit(await monthTotal(page).textContent());
  await page.getByRole("button", { name: /^Log \d+ unpaid bills?$/ }).click();
  // It asks first, listing each bill with today's date and its amount.
  await expect(page.getByText("Log these bills?")).toBeVisible();
  await expect(bills.getByText("Water · 6 Dec")).toBeVisible();
  await page.getByRole("button", { name: /^Log \d+$/ }).click();
  await expect(water).toContainText("Logged");
  await expect.poll(async () => ringgit(await monthTotal(page).textContent())).toBeGreaterThanOrEqual(before + 88.8 - 0.001);
});
