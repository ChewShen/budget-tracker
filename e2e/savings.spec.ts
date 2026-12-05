import { expect, test } from "@playwright/test";
import { ringgit, startDemo } from "./helpers";

test.beforeEach(async ({ page }) => startDemo(page));

test("record this month's balances: they start from last month's, and net worth follows", async ({ page }) => {
  await page.getByRole("link", { name: "Savings" }).click();
  await expect(page.getByText("Not recorded yet")).toBeVisible();
  // "Starts from your November balances (RM 12,345.67), so you only change what moved."
  const startsFrom = await page.getByText(/^Starts from your November balances/).textContent();
  const november = ringgit(startsFrom?.match(/\(([^)]+)\)/)?.[1] ?? "");
  expect(november).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Record December balances" }).click();
  const sheet = page.getByRole("dialog", { name: "Update balances" });
  // Each account starts filled in with November's balance; one of them grew by RM 1,000.
  const first = sheet.getByRole("textbox").first();
  const was = Number(await first.inputValue());
  await first.fill((was + 1000).toFixed(2));
  await sheet.getByRole("button", { name: "Save balances" }).click();
  await expect(sheet).toBeHidden();

  const netWorth = page.getByText(/^Net worth on /).locator("xpath=following-sibling::*[1]");
  await expect.poll(async () => ringgit(await netWorth.textContent())).toBeCloseTo(november + 1000, 2);
  await expect(page.getByRole("button", { name: "Update balances" })).toBeVisible();
});
