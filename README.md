# 💰 Personal Monthly Budget & Wealth Tracker (Web & Mobile PWA)

A full-stack, mobile-first personal finance app that replaced my Excel budget sheet: log an expense in a few taps on the phone, and get the analytics a spreadsheet never gave me — where the month is heading, what's unusual, which bills are still unpaid and how long my savings would last.

Hosted $100\%$ free on **Vercel** and **Supabase (PostgreSQL)** with no expiring trial periods or server costs.

**▶ 75-second case study:** the problem, the constraints, the app, how it works and how it's tested (made-up demo data).

https://github.com/user-attachments/assets/a3277a7f-38c4-4261-bafd-6edd312980db

## 👀 Try It Without an Account

**Live app: [budget-tracker-gold-sigma.vercel.app](https://budget-tracker-gold-sigma.vercel.app)**

On the sign-in page, tap **Try the demo**. You get the full app with made-up sample data:

- Add, edit and delete expenses, set up monthly bills, categories and savings balances
- Explore the analytics: month-end forecast, insights, spending calendar, savings rate and emergency fund
- Works on your phone too, and can be added to the home screen

Guest mode never touches the database and stores nothing in your browser, so **nothing you enter is saved**: a refresh starts over.

## 📸 Screenshots

| Overview | Analytics |
| :---: | :---: |
| ![Overview: month total, forecast, daily spending, key stats and budgets](docs/screenshots/overview.png) | ![Insights, monthly trend with forecast, categories and top tags](docs/screenshots/analytics.png) |

| Savings | Goals |
| :---: | :---: |
| ![Savings: net worth by account, what's owed on instalments and the emergency fund](docs/screenshots/savings.png) | ![Goals with trade-in and vouchers, and a plan being paid off](docs/screenshots/goals.png) |

| Mobile | Add expense | Inbox (from a double-tap) | Sign in / demo |
| :---: | :---: | :---: | :---: |
| ![Overview on a phone](docs/screenshots/mobile-overview.png) | ![Add expense sheet with recent shortcuts and numpad](docs/screenshots/mobile-add-expense.png) | ![Inbox: payments read off receipts, sorted by remembered shops and the time of day](docs/screenshots/mobile-inbox.png) | ![Sign-in page with Try the demo](docs/screenshots/mobile-login.png) |

*All screenshots use the app's made-up demo data.*

## 🧪 Engineering Highlights

What's behind the screens, in short (details and reasons in [`docs/decisions.md`](docs/decisions.md)):

- **Privacy enforced by the database, and tested.** Every table has owner-only Row-Level Security, and an expense, bill, budget or rule can only point at your own categories, tags, goals and accounts. CI rebuilds the whole database from the migrations on a real Postgres ([PGlite](https://pglite.dev)), runs them all twice, and signs in as two accounts to prove neither can see, change or point at the other's data. It also checks that the one-file fresh install (`scripts/schema.sql`) builds exactly the same database.
- **228 automated tests** ([Vitest](https://vitest.dev)) in a few seconds: money and date logic (forecast, budgets, instalments by amount, reminders), the receipt and statement readers, the Shortcut endpoint with its rate limit, the MCP server, and the database. GitHub Actions runs them with type-check, lint and a production build on every push and PR.
- **Backups that are proven to restore.** A weekly GitHub Actions job dumps the database and encrypts it with [age](https://age-encryption.org) before upload (the repo is public); CI backs up a sample database and restores it into an empty Postgres 17 on every push, comparing what came back.
- **Browser tests** ([Playwright](https://playwright.dev)) click through adding, editing and undoing an expense, editing and logging a bill, and recording savings balances, in demo mode on a phone-sized screen, on every push.
- **Automation without bank access.** Malaysian banks don't offer third-party linking, so an iPhone Shortcut reads the payment screen on the phone and sends only the text. One rule-based reader (no AI, nothing sent to third parties) handles TnG, banking apps and shop apps, grown from real receipts, each kept as a test with made-up details.
- **Ask Claude about your budget (MCP).** A local, read-only [MCP](https://modelcontextprotocol.io) server with eight tools (month summary, expenses, compare with usual, bills, budgets, savings and net worth, goals, Inbox) that reuse the app's own logic, so answers match the screens. It runs on the demo data by default; your account is opt-in and read as you under RLS. See [`docs/mcp.md`](docs/mcp.md).
- **Background jobs that report back.** Nightly reminders (Vercel Cron + Web Push), bill auto-add (`pg_cron`) and backups log each run; the app warns when one fails or stops.
- **Free to run:** Vercel, Supabase and GitHub free plans.

---

## 📱 Highlights & Features

### ⚡ Fast entry
- **Add an expense in a few taps**: numpad sheet, **Recent** shortcuts (tag + last amount), and a tag picked for the time of day (breakfast, lunch, dinner…), which keeps working if you rename it.
- **Edit or delete** any entry, with a 5-second **Undo**; failed saves roll back with **Retry**.
- **Your own categories and tags** (with icons), created in Settings or on the spot while adding, in **your own order**.
- Installable **PWA** for iOS/Android home screens; keyboard entry on desktop.

### 📊 Analytics
- **Month-end forecast**: "On pace for RM 2,084 by 30 Sep", from everyday spending plus bills still to come.
- **Compared with usual**: each category against its 3-month average (pro-rated for the current month).
- **Insights**: plain-English highlights such as tags above or below usual, no-spend days and weekend-heavy spending.
- **Monthly trend**, **spending calendar** (days shaded by spend), **fixed vs flexible** split and **year to date**.

### 🤖 Automation
- **iPhone Shortcuts send expenses to an Inbox**: double-tap the back of the phone on a TnG (or any) payment screen and it's read on the phone and sent; Apple Pay purchases can be sent automatically; or say "Hey Siri, log expense".
- **Inbox to confirm**: amount, merchant and date are filled in; check, pick or change the tag, and add. Nothing goes into your spending unconfirmed.
- **Shops it remembers**: tick Remember and a shop's next payments arrive sorted: "always food, meal by time" (a mamak at 8am is Breakfast, at 9pm Dinner) or "always Food · Coffee". Managed in Settings → Automation.
- **Works with banking apps too** (Hong Leong Bank, Public Bank via its shared receipt, ZUS…), and apps that block screenshots can share their receipt to a "Log Receipt" shortcut instead.
- **Personal tokens** (Settings → Automation): only a hash is stored, a token can only add Inbox items (never read data), and it can be revoked any time.

### 🧾 Monthly bills
- Choose which tags are monthly bills, with an optional **expected amount** and **due day**.
- Overview shows **Logged / Due in 2 days / Overdue / Missing**, and logs unpaid bills in one tap.
- **Instalment plans** are bills that end: they only count (forecast, budgets, reminders, auto-add) from the first payment to the last. Payments count **by amount**, so paying early, two months at once or the rest at once all work; **Pay off the rest** settles it in one tap.
- **Auto-add** fixed bills on their due day via a daily **pg_cron** job in Postgres.

### 🚦 Budgets & reminders
- **Monthly budget per category**: Overview shows spend against each limit, the pace ("on pace for RM 430"), what's left per day, and flags budgets at risk or over.
- **Phone notifications** around 8pm: bills due tomorrow or overdue, goal vouchers about to expire, budgets at 80% or over, and an optional "nothing logged today" nudge. Each is sent once; Settings shows a preview of what would go out tonight.

### 🏦 Savings & salary
- **Malaysian salary engine**: EPF, SOCSO and EIS deductions, take-home pay and savings rate (editable).
- **Your own savings accounts** (banks, e-wallets, EPF, investments): add, rename or archive them, mark each as liquid or locked, and record month-end balances with daily-compounded interest estimates.
- **Emergency fund**: months of spending covered, a goal, and when you'll reach it at your pace.
- **Where it changed**: balance changes by account, the **untracked cash** check (growth vs. what the budget says you saved) and **savings rate by month**.

### 🎯 Goals
- Save toward things you want: progress, "set aside RM X/month to make it by <date>" with **on track / behind**, or when you'll be ready at your pace.
- **Trade-in value** and **discounts & vouchers** (RM or %, with expiry dates) come off the target; expiring vouchers are flagged, expired ones stop counting.
- **Bought it** logs what you paid as a one-off expense; money set aside for goals is kept separate from your emergency fund.
- **Bought on instalments** (Atome, SPayLater, 0% card plans…): down payment (prefilled with what you set aside), number of payments and optional interest/fees. Each payment becomes a monthly bill that ends after the last one, with reminders and auto-add; the goal shows **Paying off: 2 of 12 paid · RM 3,749 left**, and Savings shows what's still owed and **net worth after what you owe**. Plan payments go under their own **Instalments** category, so they don't count as new shopping.

### 🔐 Data & privacy
- **Email + password sign-in**, no public sign-up; every table locked with owner-only **Row-Level Security**.
- **Multiple accounts**: friends get their own separate data (categories and tags included), starting from a default set. Accounts are added in the Supabase dashboard; each person can change their password in Settings.
- **Guest mode** with generated demo data, isolated from the database.
- **Export**: month or all expenses as Excel-friendly CSV, savings balances, or a full JSON backup.
- **Weekly encrypted backups** of the whole database (GitHub Actions + age), tested by a restore in CI; see [Backups](#6-backups-recommended).
- **Background job health**: Settings → Account shows when reminders, bill auto-add and backups last ran; Overview warns when one fails or stops.
- Refined dark theme with a light mode, and layouts that adapt to touch and mouse.

---

## 📖 Using the App

The [**User Guide**](docs/user-guide.md) explains every feature step by step: adding expenses, bills and instalments, budgets, goals, savings, reminders, automation with iPhone Shortcuts, and troubleshooting. Inside the app, **Settings → Help** has the short version.

---

## 🛠️ Tech Stack

- **Frontend & App Framework**: [Next.js 15 (App Router)](https://nextjs.org/) + [React 19](https://react.dev/)
- **Styling & UI**: [Tailwind CSS](https://tailwindcss.com/) + [Lucide Icons](https://lucide.dev/) + Inter font
- **Charts & Visualizations**: [Recharts](https://recharts.org/) plus custom accessible bar lists and a calendar heatmap
- **Database & Authentication**: [Supabase (PostgreSQL)](https://supabase.com/) with Row-Level Security (RLS) and `pg_cron`
- **PWA & notifications**: Web App Manifest, home-screen icons, a push-only service worker and Web Push (VAPID, [`web-push`](https://github.com/web-push-libs/web-push))
- **Hosting & jobs**: [Vercel](https://vercel.com/) (free Hobby tier) with Vercel Cron for daily reminders
- **Quality**: TypeScript, ESLint, Vitest (logic, receipt reading, the ingest endpoint, and every migration + RLS replayed on PGlite), GitHub Actions CI on every push and PR

Why these tools and the main design choices: [`docs/decisions.md`](docs/decisions.md).

---

## 🏗️ Architecture Overview

![System diagram: the app reads and writes Supabase directly as the signed-in user under RLS; only the ingest and reminders routes on Vercel use the service role key, and pg_cron adds due bills inside Postgres](docs/architecture/system.svg)

The browser talks to Supabase directly, signed in as you, so Row-Level Security decides every row it can see. Vercel serves the pages and runs only the two server routes that have no signed-in user: `/api/ingest` (payments from the iOS Shortcut) and `/api/reminders` (the 8pm push). Those two, and the weekly backup, are the only things holding keys that get past RLS.

More diagrams, drawn from the code at v0.29.0:

| Diagram | Shows |
| :--- | :--- |
| [Data model](docs/architecture/data-model.svg) | The core tables and how they reference each other |
| [Capturing a payment](docs/architecture/payment-capture.svg) | Shortcut → `/api/ingest` → Inbox → your confirmation |
| [Scheduled jobs](docs/architecture/scheduled-jobs.svg) | 00:05 bill auto-add, Sunday 02:00 backup, 20:00 reminders |
| [Database setup](docs/architecture/database-setup.svg) | `schema.sql` versus the migration path |
| [Shipping a change](docs/architecture/shipping.svg) | Push → CI and preview → PR into `main` → production → tag |
| [Releasing a version](docs/architecture/release-flow.svg) | Checks → version bump → PR → production → tag → smoke test, with rollback |

All of them with explanations, in light and dark: open [`docs/architecture/index.html`](docs/architecture/index.html) in a browser. To change them, edit [`docs/architecture/generate.py`](docs/architecture/generate.py) and run `python docs/architecture/generate.py`.

---

## 📂 Project Structure

```
budget-tracker/
├── src/
│   ├── app/                    # Next.js App Router: one folder per page
│   │   ├── page.tsx            # Overview (the home screen)
│   │   ├── transactions/  inbox/  goals/  savings/  login/
│   │   ├── settings/           # Account, bills, budgets, categories, reminders, …
│   │   └── api/
│   │       ├── ingest/         # POST from the iOS Shortcut → Inbox (service role)
│   │       └── reminders/      # Vercel Cron, 8pm MYT → Web Push (service role)
│   ├── components/             # UI pieces: charts, sheets, forms, navigation
│   ├── lib/                    # Logic with no UI: formulas, bills, budgets, ingest, …
│   │   └── supabase/           # Browser client and config
│   └── middleware.ts           # Refreshes the session; signed-out → /login
├── mcp/                        # Read-only MCP server for Claude: tools, data loading (docs/mcp.md)
├── public/
│   ├── sw.js                   # Service worker: push notifications, icon badge
│   ├── manifest.json           # PWA install settings
│   └── help/                   # Screenshots used by the in-app help
├── scripts/
│   ├── schema.sql              # One-file setup for a new Supabase project
│   ├── migrations/             # Every schema change, and the order to run them
│   ├── legacy/                 # How the first database was built (the tests replay it)
│   └── backup.sh  restore-backup.sh
├── tests/
│   ├── db/                     # Schema, RLS and migrations replayed on PGlite
│   ├── backup/                 # Backup → restore round trip (CI)
│   ├── mcp/                    # MCP tools on the demo data, and the server over stdio
│   └── *.test.ts               # Formulas, receipt reading, ingest, inbox, job health
├── docs/
│   ├── architecture/           # Diagrams (SVG + index.html) and their generator
│   ├── changelog.md  decisions.md  release-flow.md  version-bump.md
│   ├── roadmap.md  user-guide.md
│   └── screenshots/
├── .github/workflows/          # ci.yml (every push and PR), backup.yml (weekly)
└── vercel.json                 # Cron schedule for /api/reminders
```

---

## 🗄️ Database Schema & Setup

### New Supabase project
One file sets up the whole database:
1. Supabase Dashboard → **Database → Extensions** → enable **pg_cron** (for the nightly bill auto-add).
2. Paste [`scripts/schema.sql`](scripts/schema.sql) into the **SQL Editor** and click **Run**. It creates every table already locked down with owner-only Row-Level Security, the new-account setup and the nightly job. The last result should show `rls = true` for every table.
3. **Authentication → Users → Add user → Create new user** with your email and a strong password (tick **Auto Confirm User**). Your account gets a profile and a starter set of categories and tags.
4. **Authentication → Sign In / Providers → Email** → turn off **Allow new users to sign up**.

Then sign in and make the categories and tags your own in **Settings**, or try the app first with **Try the demo** (sample data, nothing saved). `schema.sql` refuses to run on a database that's already set up.

### Already set up?
Changes to the database ship as files in [`scripts/migrations/`](scripts/migrations/). Run each new one once in the SQL Editor, in the order [its README](scripts/migrations/README.md) lists them.

### Adding a friend
Sign-up stays off, so strangers can't create accounts. To give someone their own account:
1. Supabase Dashboard → **Authentication → Users → Add user → Create new user**: their email, a temporary password, and tick **Auto Confirm User** (no email is sent).
2. Send them the app link, their email and the temporary password.
3. They sign in and change it in **Settings → Account → Change password**.

They start with the default categories and tags and see none of your data; you see none of theirs. To remove someone, delete the user in the same screen: all their data is deleted with them.

---

## 🚀 Getting Started Locally

### 1. Prerequisites
- **Node.js**: v20+ or v22+
- **Git**
- A free account on [Supabase](https://supabase.com)
- A free account on [Vercel](https://vercel.com)

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Create `.env.local` in your root directory:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
```
Use the **publishable** key (`sb_publishable_…`) on newer Supabase projects, or the legacy **anon** key; both are public by design (RLS protects the data). Never put the **secret** key here.

### 4. Available Commands
```bash
npm run dev         # Start local development server on http://localhost:3000
npm run type-check  # Verify TypeScript compilation (tsc --noEmit)
npm run lint        # ESLint (flat config in eslint.config.mjs)
npm test            # All tests (Vitest): logic, receipt reading, /api/ingest, database + RLS
npm run test:watch  # Re-run tests as you edit
npm run build       # Build optimized Next.js production bundle
npm run e2e         # Browser tests (Playwright) on a production build, in demo mode
npm run mcp         # The MCP server for Claude, on the demo data (see docs/mcp.md)
```

### 5. Reminders (optional)
Phone notifications are sent by a daily Vercel Cron job (`vercel.json`, 12:00 UTC = 8pm Malaysia time) that calls `/api/reminders`. To turn them on:

1. Run `scripts/migrations/2026-09-29_reminders.sql` in the Supabase SQL Editor.
2. Generate a key pair: `npx web-push generate-vapid-keys`.
3. Add these environment variables in Vercel (Project → Settings → Environment Variables), then redeploy:

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public key from step 2 |
   | `VAPID_PRIVATE_KEY` | Private key from step 2 |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → **Secret keys** → `default` (`sb_secret_…`). Older projects can use the legacy `service_role` key instead. Lets the nightly job read each account's data, so it's server only: never `NEXT_PUBLIC_`, never the publishable/anon key. |
   | `CRON_SECRET` | Any long random string, e.g. `openssl rand -hex 32`. Vercel sends it to the cron route; other callers get 401. |

   Add them under the **project's** Settings (not team-wide), tick **Production**, and redeploy: deployments only pick up variables that existed when they were built.

4. On each device: **Settings → Reminders → Turn on**, then **Send a test**. On iPhone/iPad (iOS 16.4+) this only works from the Home Screen app, not a Safari tab.

**Check the nightly job:** Vercel → Settings → **Cron Jobs** → **Run**, then **Logs** filtered to `/api/reminders` (the free plan keeps logs for about an hour, so check right after). Each run logs a line starting with `[reminders]`:

| Result | Meaning |
| --- | --- |
| 200 · `Done: {"users":1,"nothingDue":1,"sent":0,…}` | Working; nothing was due for that account tonight |
| 200 · `Done: {…,"sent":2,…}` | Working; 2 reminders sent |
| 401 · `CRON_SECRET isn't set` | Add `CRON_SECRET` for Production and redeploy |
| 500 · `missing SUPABASE_SERVICE_ROLE_KEY` (or another name) | Add that variable and redeploy |
| 500 · `couldn't read push_subscriptions: Invalid API key` | `SUPABASE_SERVICE_ROLE_KEY` isn't the secret / service_role key |

"Send a test" only needs the VAPID keys, so it can work while the nightly job doesn't.

To run the job by hand: `curl -H "Authorization: Bearer $CRON_SECRET" https://<your-app>/api/reminders` (sends anything due, once).

Each run is also logged in the app (`job_runs`, after `2026-10-04_job_runs.sql`): **Settings → Account → Background jobs** shows the last run, and Overview warns if a night fails or is missed.

### 6. Backups (recommended)
Supabase's free plan has no backups you can download, so a weekly GitHub Actions job ([`.github/workflows/backup.yml`](.github/workflows/backup.yml), Sundays 2am Malaysia time) makes one with [`scripts/backup.sh`](scripts/backup.sh): every table, policy and function, plus the accounts. Because this repository is public (anyone signed in to GitHub can download its Actions files), each backup is **encrypted with [age](https://age-encryption.org) before upload**, for a key that only you hold. CI restores a backup into an empty Postgres on every push ([`tests/backup/roundtrip.sh`](tests/backup/roundtrip.sh)), so a change that would break restoring is caught.

**Set up (once):**
1. On your Mac: `brew install age`, then `age-keygen -o ~/budget-backup-key.txt`. It prints your **public key** (`age1…`).
2. Keep `~/budget-backup-key.txt` safe and **somewhere besides this Mac** (a password manager or USB stick). It's the only way to open the backups; it never goes to GitHub.
3. GitHub → the repository → **Settings → Secrets and variables → Actions**:
   - **Variables → New repository variable**: `BACKUP_AGE_RECIPIENT` = the `age1…` public key.
   - **Secrets → New repository secret**: `SUPABASE_DB_URL` = Supabase → **Connect** → **Session pooler** connection string (`postgresql://postgres.<project>:<password>@aws-….pooler.supabase.com:5432/postgres`, with your database password filled in). GitHub's runners need the pooler (IPv4); the direct connection is IPv6 only.
4. **Actions → Backup → Run workflow**. When it's green, **Settings → Account → Background jobs** shows *Database backup: last ran …*.

`SUPABASE_DB_URL` gives full access to the database, like the service role key. GitHub keeps it encrypted and never gives it to pull requests from forks; the workflow only runs on its schedule or when you start it. To cut it off, reset the database password in Supabase (Project Settings → Database).

**Download and check a backup:** Actions → Backup → a run → **Artifacts** → download and unzip, then
`age -d -i ~/budget-backup-key.txt budget-backup-YYYY-MM-DD.tar.gz.age | tar -tz` lists `public.sql`, `auth_users.sql` and `README.txt`. Backups are kept for 90 days (about 13).

**Restore** (into a **new, empty** Supabase project; the script refuses a database that already has the app's tables):
1. Create the project, enable **pg_cron** (Database → Extensions), and install `psql` (`brew install libpq`, then `brew link --force libpq`).
2. `DB_URL='<new project's session pooler string>' scripts/restore-backup.sh budget-backup-YYYY-MM-DD.tar.gz.age ~/budget-backup-key.txt`
3. Run every file in [`scripts/migrations/`](scripts/migrations/README.md) again, in the order listed there (they're safe to re-run). This brings back the new-account trigger and the nightly auto-add schedule, which live outside the backed-up schema.
4. Point Vercel at the new project (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`), turn off sign-ups in its Auth settings, and redeploy. Passwords are kept, so everyone signs in as before.

GitHub pauses scheduled workflows in public repositories after 60 days without a commit. If that happens, Overview warns that the backup is late; re-enable it under Actions → Backup.

---

## 📱 Mobile PWA Installation Guide

1. Deploy your app to **Vercel** (connect GitHub repository $\to$ click **Deploy**).
2. Open your deployed URL on your phone:
   - **iOS (Safari)**: Tap the **Share** button $\to$ tap **"Add to Home Screen"**.
   - **Android (Chrome)**: Tap the **Three Dots Menu** $\to$ tap **"Install App"** or **"Add to Home screen"**.
3. Launch from your home screen. It will open full-screen without browser URL bars, exactly like a native app.

---

## 📐 Core Financial Formulas

| Metric | Formula |
| :--- | :--- |
| **Net Salary** | $\text{Gross} - (\text{Gross} \times 0.11) - 17.25 - 6.90$ |
| **Net Cash Saved** | $\text{Net Salary} - \text{Total Spend}$ |
| **Savings Rate** | $\frac{\text{Net Cash Saved}}{\text{Net Salary}} \times 100\%$ |
| **Daily Average** | $\frac{\sum \text{Spend (where is\_one\_off = false)}}{\min(\text{DaysInMonth}, \text{CurrentDay})}$ |
| **Monthly Interest** (per liquid account) | $\text{Balance} \times \left( \left(1 + \frac{\text{Rate}}{365}\right)^{\text{DaysInMonth}} - 1 \right)$ |
| **Untracked Cash** | $(\text{Total Liquid}_{\text{curr}} - \text{Total Liquid}_{\text{prev}}) - \text{Net Cash Saved}$ |

Liquid = every savings account not marked as locked (EPF and similar count toward net worth only).

---

## 📄 License
MIT License. Created for personal financial tracking.
