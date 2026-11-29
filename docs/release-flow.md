# Release Flow & Deployment Lifecycle

This document describes the branching strategy, verification pipeline, CI/CD automation, and rollback procedures for the **Personal Budget & Wealth Tracker**.

---

## 1. Branching Strategy (One Branch per Change → `main`)

Each change gets its own short-lived branch from `main`, and goes into `main` through a Pull Request:

```
[feat/<topic>] ────────────●── PR (CI + Vercel preview) ──┐
                                                          ▼
  main ───────────────────────────────────────────────────●───────────► (Production)
                                                          ▲
                                                          │
                                                    Git Tag: vX.Y.Z
                                                    Auto-deploy to Vercel
```

* **`main`**: The production branch. Every commit on `main` is production-ready and automatically triggers a live deployment on Vercel. The `protect-main` ruleset requires a Pull Request and blocks force-pushes and deletion.
* **Change branches (`<type>/<topic>`)**: one per change, branched from an up-to-date `main` and deleted after the merge. The type is the same as in the commit messages: `feat/telegram-logging`, `fix/numpad-alignment`, `docs/readme-cleanup`, `chore/deps`. Name it for what it does, not the date (git already records that). The PR's Vercel preview URL is the staging check before merging.
* **Hotfixes (`hotfix/<issue>`)**: the same, for an urgent production fix that skips everything else in flight.

```bash
git switch main && git pull
git switch -c feat/<topic>
# ...commit, push, open the PR into main...
# after the merge:
git switch main && git pull && git branch -d feat/<topic>
```

(Until v0.29.0 all work went through one long-lived branch, `chewshen`, and before v0.27.1 also through a `dev` branch. See [`decisions.md`](decisions.md) for why both were dropped.)

---

## 2. Release Lifecycle Stages

![Releasing a version: develop, run the checks and bump the version on the change branch; open a PR into main; merge so Vercel deploys production; smoke test. The tag goes on the merge commit (normal) or on the release commit (folded). If production is broken, roll back in Vercel.](architecture/release-flow.svg)

1. **Develop and test** locally (`npm run dev`).
2. **Run the checks** ([section 3](#3-pre-release-verification-checklist)).
3. **Bump the version and changelog** on the change branch ([`version-bump.md`](version-bump.md)).
4. **Open a PR into `main`**: CI and the Vercel preview run on it ([section 4](#4-deployment-pipeline-cicd)).
5. **Merge**: Vercel deploys `main` to production.
6. **Tag** the merge commit on `main`. For a folded release, tag the release commit on the change branch instead, before merging.
7. **Smoke test** on desktop and phone ([section 5](#5-post-release-verification-smoke-testing)). If it's broken, use [Instant Rollback](#instant-frontend-rollback--30-seconds) first, then fix forward.

---

## 3. Pre-Release Verification Checklist

Before opening a PR or tagging a release, execute this verification sequence:

```bash
npm run type-check   # Strict TypeScript type safety (tsc --noEmit)
npm run lint         # ESLint (flat config in eslint.config.mjs)
npm test             # All tests (Vitest, see "Tests" below)
npm run build        # Next.js production build verification
```

### Checklist Criteria:
- [x] **Type Safety**: `npm run type-check` passes with zero errors.
- [x] **Linting**: `npm run lint` passes without warnings or errors.
- [x] **Tests**: `npm test` passes (logic and Excel formula parity, receipt reading, `/api/ingest`, database migrations and RLS).
- [x] **Production Build**: `npm run build` completes successfully.
- [x] **Mobile Responsiveness**:
  - [x] Mobile viewport verified (iPhone Safari & Android Chrome dimensions).
  - [x] Tactile numpad modal opens and closes smoothly.
- [x] **Changelog**: `docs/changelog.md` updated with release notes under the new version header.

---

## 4. Deployment Pipeline (CI/CD)

![Shipping a change: a push runs CI (checks and backup round trip) and a Vercel preview; the PR is merged into main, Vercel deploys production, any migration is run by hand, and the release is tagged.](architecture/shipping.svg)

### Continuous Integration (GitHub Actions)
[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs on every push to any branch, and on every pull request to `main`:
1. Clean install dependencies (`npm ci`, Node 22).
2. TypeScript type-check.
3. ESLint.
4. Tests (`npm test`); Vercel never runs these.
5. Production build, with placeholder Supabase values (no secrets in CI).
6. A separate job, **backup round trip**: two real Postgres 17 containers; build the database, back it up with `scripts/backup.sh`, restore into the empty one with `scripts/restore-backup.sh`, re-run the migrations and compare (`tests/backup/`).

The weekly **Backup** workflow (`.github/workflows/backup.yml`) is separate: it runs on Sundays or by hand, needs the `SUPABASE_DB_URL` secret and `BACKUP_AGE_RECIPIENT` variable (README → Backups), and logs each run in the app.

A failing step shows a red ❌ on the commit and the PR. Don't merge until it's green.

### Tests
Vitest, in [`tests/`](../tests/), about a second for the lot:
- `tests/logic.test.ts`: forecast, budgets, bills and auto-add, instalments (terms in whole sen, amount owed), reminders, the Add expense date, savings, goals, and the salary and interest formulas against the original Excel results.
- `tests/ingest.test.ts`: reading TnG receipts, success screens and transfers (amount, payee, date, time, reference), and merchant rule matching.
- `tests/inbox.test.ts`: what an Inbox item starts as (a remembered shop's tag, Food with the meal by time, the time-of-day guess). Example text uses made-up names and numbers only.
- `tests/ingest-endpoint.test.ts`: `/api/ingest` with a stand-in database: token errors, duplicates, the Inbox cap and the notification text.
- `tests/db/`: an in-memory Postgres ([PGlite](https://pglite.dev)) with stand-ins for Supabase's roles, `auth.users`, `auth.uid()` and pg_cron. It builds the database as a real one was built (`scripts/legacy/initial_tables.sql`, example data loaded like the original spreadsheet import, `scripts/legacy/secure_rls.sql`, then every migration in the order `scripts/migrations/README.md` lists), runs the migrations a second time, and then signs in as two accounts to check that neither can see, change or point at the other's data.

New migration? List it in [`scripts/migrations/README.md`](../scripts/migrations/README.md) (the database tests read the order from there) and make the same change in `scripts/schema.sql` (`tests/db/schema.test.ts` checks a fresh install matches). New table? Add it to `OWNED_TABLES` in `tests/db/database.test.ts` so the privacy checks cover it.

### Continuous Deployment (Vercel)
* Every push builds on Vercel; the build also type-checks and lints, so a broken build never goes live.
* Pushes to `main` deploy to production; every other branch gets a preview URL.
* Preview deployments use the **same Supabase project** as production, so test data entered there is real data.
* Environment variables are set in Vercel → Settings → Environment Variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and for reminders `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (the Supabase **secret** key, `sb_secret_…`) and `CRON_SECRET` (see README → Reminders). `NEXT_PUBLIC_` values are baked in at build time, so changing one needs a redeploy.
* **Database migrations are run by hand** in the Supabase SQL Editor, in the order `scripts/migrations/README.md` lists them, before or right after the deploy that needs them. The app tolerates a missing migration (it says which file to run), so the order is forgiving.

---

## 5. Post-Release Verification (Smoke Testing)

After Vercel reports successful deployment:

1. **Desktop Smoke Test**:
   * Open the production URL in Chrome / Edge.
   * Verify the Monthly Cockpit displays correct KPIs and Recharts visuals.
   * Switch months to verify dynamic recalculation.
   * Add a test transaction $\to$ verify it appears in the ledger $\to$ delete test transaction.
2. **Mobile PWA Smoke Test**:
   * Open the PWA on your phone.
   * Tap the Quick-Add **"+"** button.
   * Log an expense (e.g. `Lunch RM 12.00`).
   * Confirm optimistic UI update and background Supabase cloud sync.

---

## 6. Rollback & Disaster Recovery Procedures

### Instant Frontend Rollback (< 30 seconds)
1. Go to the [Vercel Dashboard](https://vercel.com).
2. Navigate to **Deployments**.
3. Locate the previous stable deployment.
4. Click `...` $\to$ **Instant Rollback**.
5. The previous working version is restored immediately worldwide.

### Database Backups
* **Supabase Free plan has no automatic backups** (daily backups start on the Pro plan). Take manual backups before schema changes.
* **Transactions**: Overview → **Export** downloads all transactions as CSV.
* **In the app**: Overview → **Export** → **Full backup** downloads everything for your account (expenses, savings accounts and balances, categories, bills, goals, salary) as JSON.
* **Everything, all accounts**: Supabase Dashboard → Table Editor → each table → **Export to CSV**, or with the database connection string from Dashboard → Connect:
  ```bash
  pg_dump "$DATABASE_URL" --schema=public --data-only > backup-$(date +%F).sql
  ```
