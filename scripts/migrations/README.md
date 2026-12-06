# Migrations

A database set up before a change runs that change as a migration. A new project doesn't need any of these: [`scripts/schema.sql`](../schema.sql) already includes them all.

Run each new file once in the Supabase **SQL Editor**, in the order listed here. Files from the same day depend on each other, so the file names alone don't give the order. Every file is safe to re-run. The tests replay this list in this order, and fail if a file in this folder is missing from it.

## Order

- `2026-09-28_manage_categories_tags.sql`: adds `categories.icon` and lets the owner add, rename and delete categories and tags.
- `2026-09-28_monthly_bills.sql`: adds expected amount and due day to `recurring_sentinel`, one row per bill, and carries over the 8 bills the app used to hard-code.
- `2026-09-28_auto_bills.sql`: per-bill "Add automatically" switch and a daily `pg_cron` job (00:05 Malaysia time) that adds due auto bills. Needs the `pg_cron` extension (Dashboard → Database → Extensions).
- `2026-09-28_emergency_goal.sql`: adds `user_profiles.emergency_months` (emergency fund goal on the Savings page, default 6).
- `2026-09-29_goals.sql`: `goals` (targets with optional trade-in and discounts) and `goal_contributions` (money set aside) tables, owner-only RLS. Re-runnable: running it again adds anything new.
- `2026-09-29_budgets.sql`: `budgets` table (monthly limit per category), owner-only RLS.
- `2026-09-29_reminders.sql`: `push_subscriptions` (devices), `reminder_settings` (which reminders) and `reminder_log` (what was already sent) for phone notifications. See [Reminders](../../README.md#5-reminders-optional).
- `2026-09-30_multi_user.sql`: each account gets its own categories and tags (existing ones stay yours), category names are unique per account, expenses/bills/budgets can only use your own categories and tags, and new accounts start with a profile and a default set of categories and tags. See [Adding a friend](../../README.md#adding-a-friend).
- `2026-09-30_roles.sql`: marks each account's food category and meal tags (breakfast, lunch, tea time, dinner, late night) so the Food & dining card and the time-of-day tag in Add expense keep working after renames; new accounts also get a Supper tag. Starred in Settings → Categories & tags.
- `2026-09-30_savings_accounts.sql`: savings become per-person accounts (`savings_accounts`) with a month-end balance each (`savings_balances`) instead of the fixed Main checking / GXBank / RYT / EPF columns. Your history is copied over (same account names, net worth per month unchanged; its last query lists each account); `monthly_savings` is kept as a backup until `2026-12-06_drop_monthly_savings.sql`.
- `2026-10-01_instalments.sql`: instalment plans on monthly bills (number of payments, first payment month, linked goal, price and down payment), owner checks for the linked goal, and the daily auto-add job skipping plans outside their months.
- `2026-10-03_inbox.sql`: `api_tokens` (hashed personal tokens), `inbox_items` (captured expenses to confirm) and `merchant_rules` (merchant → tag), owner-only, for Settings → Automation and the Inbox. The endpoint `/api/ingest` needs `SUPABASE_SERVICE_ROLE_KEY` (same as reminders).
- `2026-10-03_inbox_reference.sql`: a `reference` on Inbox items (a receipt's reference numbers), so the same receipt sent twice is only added once.
- `2026-10-04_job_runs.sql`: `job_runs`, a log of background jobs (nightly reminders, the nightly bill auto-add, weekly backups, Shortcut errors) shown in Settings → Account, with a warning on Overview when one fails or stops running. The auto-add job now logs each run. Its last query runs the auto-add once (adding any bill due today, as tonight's run would).
- `2026-10-04_goal_contributions_owner.sql`: money set aside for a goal must be for one of your own goals (the same check every other reference has). Its last query should show 0.
- `2026-10-04_merchant_rule_categories.sql`: merchant rules remember a category, with the tag optional ("TEALIVE → Food", the meal still by payment time), for Settings → Automation → Shops it remembers. Existing rules keep their tag and get its category.
- `2026-10-08_instalments_by_amount.sql`: instalment plans count payments by amount (paying early, two months at once or the rest at once all count); the nightly auto-add only adds what's still short for the month. Its last query shows each plan's total and paid.
- `2026-10-08_instalments_category.sql`: an "Instalments" category (renamable, not deletable) for plans bought from Goals; existing ones move there with their past payments. Plans made in Settings → Monthly bills stay where they are. Its last query lists each plan and its category.
- `2026-10-08_category_order.sql`: your own order for categories (Settings → Categories & tags → Reorder); existing ones start in alphabetical order.
- `2026-11-02_inbox_reminder.sql`: an evening reminder when payments are waiting in the Inbox (on by default; Settings → Reminders).
- `2026-11-29_statement_import.sql`: `statement_lines` (bank and e-wallet statement lines already imported, so the same statement never adds anything twice), and the account that paid on expenses and Inbox items (plus a reference and source on expenses), for matching statements against what's logged.
- `2026-12-05_ingest_rate_limit.sql`: a rate limit on `/api/ingest` (each token's sends counted per minute and per day, server-only), so a leaked token or a Shortcut stuck in a loop is refused instead of using up the free plans. Until it's run, the endpoint works without the limit.
- `2026-12-06_drop_monthly_savings.sql`: drops `monthly_savings`, the old fixed-column savings table kept as a backup since `2026-09-30_savings_accounts.sql`. Refuses, changing nothing, if someone's savings there were never copied into savings accounts. Its last query should show `true`.

## Adding a migration

1. Add the file here as `YYYY-MM-DD_name.sql`, written so it's safe to re-run.
2. List it at the end of [Order](#order) with a line on what it does.
3. Make the same change in [`scripts/schema.sql`](../schema.sql). `tests/db/schema.test.ts` fails until a fresh install and a migrated database match.
4. New table? Add it to `OWNED_TABLES` in `tests/db/database.test.ts` so the privacy checks cover it.
