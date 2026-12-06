import { expect, test } from "@playwright/test";
import { startDemo } from "./helpers";

test.beforeEach(async ({ page }) => startDemo(page));

// The bar charts (Recharts): hovering shows a month's total, tapping a bar opens that month.
test("tap a month in Monthly spending to open it", async ({ page }) => {
  await expect(page.getByText("December 2026", { exact: true })).toBeVisible();
  const chart = page.locator('[aria-label="Spending by month"]');
  // Oct, Nov, Dec in three columns. Two bar series overlap in each (spent, and on pace for), so tap
  // the column near its foot, as a finger would, rather than one series' shape.
  const box = (await chart.boundingBox())!;
  const october = { x: box.width / 6, y: box.height - 30 };

  await chart.hover({ position: october });
  await expect(chart.getByText("October 2026")).toBeVisible(); // the tooltip

  await chart.click({ position: october });
  await expect(page.getByText(/^Spent in October$/)).toBeVisible();
  await expect(page.getByText("October 2026", { exact: true }).first()).toBeVisible();
});
