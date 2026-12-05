import { expect, test } from "@playwright/test";
import { addExpense, monthTotal, ringgit, startDemo, typeAmount } from "./helpers";

test.beforeEach(async ({ page }) => startDemo(page));

// An expense's row in Activity, by its amount ("Edit Lunch RM 43.21").
const row = (amount: string) => new RegExp(String.raw`^Edit .* RM\s` + amount.replace(".", String.raw`\.`) + "$");

test("add an expense: it shows in Activity and the month's total goes up", async ({ page }) => {
  const before = ringgit(await monthTotal(page).textContent());

  await addExpense(page, "43.21", "Browser test");
  await expect.poll(async () => ringgit(await monthTotal(page).textContent())).toBeCloseTo(before + 43.21, 2);

  await page.getByRole("link", { name: "Activity" }).click();
  const added = page.getByRole("button", { name: row("43.21") });
  await expect(added).toHaveCount(1);
  await expect(added).toContainText("Browser test");
});

test("edit an expense, delete it, and bring it back with Undo", async ({ page }) => {
  await addExpense(page, "43.21", "Browser test");
  await page.getByRole("link", { name: "Activity" }).click();

  // Edit: clear the amount and type a new one.
  await page.getByRole("button", { name: row("43.21") }).click();
  const sheet = page.getByRole("dialog");
  for (let i = 0; i < 5; i++) await sheet.getByRole("button", { name: "Delete digit" }).click();
  await typeAmount(sheet, "50");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: row("43.21") })).toHaveCount(0);
  const edited = page.getByRole("button", { name: row("50.00") });
  await expect(edited.filter({ hasText: "Browser test" })).toHaveCount(1);

  // Delete, then Undo within the toast's few seconds.
  const deleteButton = page.getByRole("button", { name: /^Delete .* RM\s50\.00$/ });
  const before = await deleteButton.count();
  await edited.filter({ hasText: "Browser test" }).locator("xpath=following-sibling::button[1]").click();
  await expect(page.getByText(/^Deleted .* RM 50\.00$/)).toBeVisible();
  await expect(deleteButton).toHaveCount(before - 1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: row("50.00") }).filter({ hasText: "Browser test" })).toHaveCount(1);
});
