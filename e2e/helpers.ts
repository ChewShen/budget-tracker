import { expect, type Locator, type Page } from "@playwright/test";

// The day the tests run on. Demo data is made relative to today, so a fixed day gives the same
// expenses, bills and due dates whenever the tests run. Only the date is fixed; timers still run.
export const TODAY = new Date("2026-12-06T10:00:00+08:00");

// Opens the app in demo mode, the way a visitor does: the sign-in page's "Try the demo".
export async function startDemo(page: Page) {
  await page.clock.setFixedTime(TODAY);
  await page.goto("/login");
  await page.getByRole("button", { name: /Try the demo/ }).click();
  await expect(page.getByText("Guest mode: sample data")).toBeVisible();
}

// "RM 1,061.10" → 1061.1
export const ringgit = (text: string | null) => Number((text ?? "").replace(/[^\d.]/g, ""));

// Types an amount on the add-expense numpad.
export async function typeAmount(sheet: Locator, amount: string) {
  for (const key of amount) await sheet.getByRole("button", { name: key, exact: true }).click();
}

// The month's total on Overview ("Spent in December").
export const monthTotal = (page: Page) => page.getByText(/^Spent in /).locator("xpath=following-sibling::*[1]");

// Adds an expense with the Add expense sheet (tag and date as the sheet picks them).
export async function addExpense(page: Page, amount: string, note: string) {
  await page.getByRole("button", { name: "Add expense" }).click();
  const sheet = page.getByRole("dialog");
  await typeAmount(sheet, amount);
  await sheet.getByPlaceholder("Add a note").fill(note);
  await sheet.getByRole("button", { name: "Save expense" }).click();
  await expect(sheet).toBeHidden();
}
