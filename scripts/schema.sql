-- ========================================================
-- Fresh install: the whole database in one file
-- ========================================================
-- For a NEW, empty Supabase project. Paste this whole file into the SQL Editor and click Run.
-- It builds the same database as the original setup (scripts/legacy/, then every
-- migration), already locked down: every table has owner-only Row-Level Security from the start.
--
-- Before running: Dashboard -> Database -> Extensions -> enable pg_cron (the nightly bill auto-add).
-- After running: add your account in Authentication -> Users (it gets a profile and a starter set of
-- categories and tags automatically), and turn off "Allow new users to sign up".
--
-- Already have a database? Don't run this; run new files in scripts/migrations/ instead.
--
-- Keep in sync: tests/db/schema.test.ts fails if this differs from the migrations' result.
-- ========================================================

DO $$
BEGIN
  IF to_regclass('public.transactions') IS NOT NULL THEN
    RAISE EXCEPTION 'This database is already set up. Run new files from scripts/migrations/ instead.';
  END IF;
END $$;

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

-- --------------------------------------------------------
-- 1. Tables
-- --------------------------------------------------------

-- Salary defaults and settings, one row per account.
CREATE TABLE public.user_profiles (
  id                   uuid PRIMARY KEY REFERENCES auth.users ON DELETE CASCADE,
  email                text,
  default_gross_salary numeric(10, 2) DEFAULT 3500.00,
  epf_rate             numeric(5, 4) DEFAULT 0.1100,
  socso_rate           numeric(10, 2) DEFAULT 17.25,
  eis_rate             numeric(10, 2) DEFAULT 6.90,
  created_at           timestamptz DEFAULT now(),
  emergency_months     smallint NOT NULL DEFAULT 6
                         CONSTRAINT user_profiles_emergency_months_check CHECK (emergency_months BETWEEN 1 AND 24)
);

-- Each account's categories. role marks the ones the app needs to find after a rename.
CREATE TABLE public.categories (
  id       uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  name     text NOT NULL,
  color    text DEFAULT '#3b82f6',
  icon     text, -- lucide icon key chosen in Settings; NULL = default by name
  user_id  uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  role     text CONSTRAINT categories_role_check CHECK (role IN ('food', 'instalments')),
  position integer, -- the account's own order (Settings -> Categories & tags -> Reorder)
  CONSTRAINT categories_user_name_key UNIQUE (user_id, name)
);

CREATE TABLE public.tags (
  id          uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  category_id uuid NOT NULL REFERENCES public.categories ON DELETE CASCADE,
  name        text NOT NULL,
  user_id     uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  role        text CONSTRAINT tags_role_check CHECK (role IN ('breakfast', 'lunch', 'snack', 'dinner', 'supper')),
  CONSTRAINT tags_category_id_name_key UNIQUE (category_id, name)
);

-- Expenses.
CREATE TABLE public.transactions (
  id          uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  date        date NOT NULL DEFAULT current_date,
  category_id uuid NOT NULL REFERENCES public.categories,
  tag_id      uuid NOT NULL REFERENCES public.tags,
  amount      numeric(10, 2) NOT NULL CONSTRAINT transactions_amount_check CHECK (amount > 0),
  description text,
  is_one_off  boolean NOT NULL DEFAULT false,
  created_at  timestamptz DEFAULT now(),
  reference   text, -- a receipt's or statement line's reference, for exact matching
  source      text CONSTRAINT transactions_source_check CHECK (source IS NULL OR source ~ '^[a-z][a-z0-9_-]{0,19}$'),
  account     text CONSTRAINT transactions_account_check CHECK (account IS NULL OR account ~ '^[a-z][a-z0-9_-]{0,19}$') -- which account paid
);

-- Old fixed-column savings snapshots (the spreadsheet import writes here; savings_accounts replaced it).
CREATE TABLE public.monthly_savings (
  id            uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id       uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  month         date NOT NULL, -- YYYY-MM-01
  main_checking numeric(12, 2) DEFAULT 0.00,
  gx_bank       numeric(12, 2) DEFAULT 0.00,
  gx_rate       numeric(5, 4) DEFAULT 0.0355,
  ryt_bank      numeric(12, 2) DEFAULT 0.00,
  ryt_rate      numeric(5, 4) DEFAULT 0.0000,
  epf_locked    numeric(12, 2) DEFAULT 0.00,
  CONSTRAINT monthly_savings_user_id_month_key UNIQUE (user_id, month)
);

CREATE TABLE public.goals (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  name             text NOT NULL CONSTRAINT goals_name_check CHECK (length(trim(name)) > 0),
  target_amount    numeric(12, 2) NOT NULL CONSTRAINT goals_target_amount_check CHECK (target_amount > 0),
  trade_in_name    text,
  trade_in_value   numeric(12, 2) NOT NULL DEFAULT 0 CONSTRAINT goals_trade_in_value_check CHECK (trade_in_value >= 0),
  trade_in_updated date,
  target_date      date,
  link             text,
  priority         integer NOT NULL DEFAULT 0,
  status           text NOT NULL DEFAULT 'active'
                     CONSTRAINT goals_status_check CHECK (status IN ('active', 'bought', 'archived')),
  bought_at        date,
  created_at       timestamptz NOT NULL DEFAULT now(),
  discounts        jsonb NOT NULL DEFAULT '[]'::jsonb
                     CONSTRAINT goals_discounts_is_array CHECK (jsonb_typeof(discounts) = 'array')
);

-- Money set aside for a goal.
CREATE TABLE public.goal_contributions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  goal_id    uuid NOT NULL REFERENCES public.goals ON DELETE CASCADE,
  amount     numeric(12, 2) NOT NULL CONSTRAINT goal_contributions_amount_check CHECK (amount <> 0),
  date       date NOT NULL DEFAULT current_date,
  note       text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Monthly bills, and instalment plans (installment_count + start_month).
CREATE TABLE public.recurring_sentinel (
  id                uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id           uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  tag_id            uuid NOT NULL REFERENCES public.tags,
  is_active         boolean DEFAULT true,
  expected_amount   numeric(10, 2)
                      CONSTRAINT recurring_sentinel_expected_amount_check CHECK (expected_amount IS NULL OR expected_amount > 0),
  due_day           smallint CONSTRAINT recurring_sentinel_due_day_check CHECK (due_day IS NULL OR due_day BETWEEN 1 AND 31),
  auto_log          boolean NOT NULL DEFAULT false, -- "Add automatically" (the nightly job)
  installment_count smallint
                      CONSTRAINT recurring_sentinel_installment_count_check CHECK (installment_count IS NULL OR installment_count BETWEEN 1 AND 120),
  start_month       date CONSTRAINT recurring_sentinel_start_month_check CHECK (start_month IS NULL OR EXTRACT(day FROM start_month) = 1),
  goal_id           uuid REFERENCES public.goals ON DELETE SET NULL,
  cash_price        numeric(12, 2) CONSTRAINT recurring_sentinel_cash_price_check CHECK (cash_price IS NULL OR cash_price >= 0),
  down_payment      numeric(12, 2) CONSTRAINT recurring_sentinel_down_payment_check CHECK (down_payment IS NULL OR down_payment >= 0),
  CONSTRAINT recurring_sentinel_user_tag_key UNIQUE (user_id, tag_id),
  CONSTRAINT recurring_sentinel_auto_log_needs_amount_day
    CHECK (NOT auto_log OR (expected_amount IS NOT NULL AND due_day IS NOT NULL)),
  CONSTRAINT recurring_sentinel_plan_complete
    CHECK ((installment_count IS NULL AND start_month IS NULL)
        OR (installment_count IS NOT NULL AND start_month IS NOT NULL AND expected_amount IS NOT NULL AND due_day IS NOT NULL))
);

-- Monthly limit per category.
CREATE TABLE public.budgets (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  category_id   uuid NOT NULL REFERENCES public.categories ON DELETE CASCADE,
  monthly_limit numeric(12, 2) NOT NULL CONSTRAINT budgets_monthly_limit_check CHECK (monthly_limit > 0),
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT budgets_user_id_category_id_key UNIQUE (user_id, category_id)
);

-- Reminders: devices, which reminders each account wants, and what was already sent.
CREATE TABLE public.push_subscriptions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  endpoint   text NOT NULL CONSTRAINT push_subscriptions_endpoint_key UNIQUE,
  p256dh     text NOT NULL,
  auth       text NOT NULL,
  device     text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.reminder_settings (
  user_id    uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  bills      boolean NOT NULL DEFAULT true,
  vouchers   boolean NOT NULL DEFAULT true,
  budgets    boolean NOT NULL DEFAULT true,
  daily_log  boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  inbox      boolean NOT NULL DEFAULT true -- "payments waiting in your Inbox"
);

-- Written only by the nightly job (service role): RLS on, no policies.
CREATE TABLE public.reminder_log (
  user_id uuid NOT NULL REFERENCES auth.users ON DELETE CASCADE,
  key     text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);

-- Savings: each account's own accounts, with a month-end balance each.
CREATE TABLE public.savings_accounts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  name       text NOT NULL CONSTRAINT savings_accounts_name_check CHECK (length(trim(name)) > 0),
  kind       text NOT NULL DEFAULT 'liquid' CONSTRAINT savings_accounts_kind_check CHECK (kind IN ('liquid', 'locked')),
  position   integer NOT NULL DEFAULT 0,
  archived   boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT savings_accounts_user_id_name_key UNIQUE (user_id, name)
);

CREATE TABLE public.savings_balances (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.savings_accounts ON DELETE CASCADE,
  month      date NOT NULL CONSTRAINT savings_balances_month_check CHECK (EXTRACT(day FROM month) = 1),
  balance    numeric(14, 2) NOT NULL DEFAULT 0 CONSTRAINT savings_balances_balance_check CHECK (balance >= 0),
  rate       numeric(6, 4) NOT NULL DEFAULT 0 CONSTRAINT savings_balances_rate_check CHECK (rate >= 0 AND rate < 1),
  CONSTRAINT savings_balances_account_id_month_key UNIQUE (account_id, month)
);

-- Automation (Settings -> Automation, /api/ingest): personal tokens (hashed), captured expenses
-- waiting in the Inbox, and the shops the app remembers.
CREATE TABLE public.api_tokens (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  name         text NOT NULL CONSTRAINT api_tokens_name_check CHECK (length(trim(name)) > 0),
  token_hash   text NOT NULL CONSTRAINT api_tokens_token_hash_key UNIQUE,
  token_prefix text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at   timestamptz
);

-- This minute's and today's sends per token, for the /api/ingest rate limit. Server-only (RLS on,
-- no policies).
CREATE TABLE public.api_token_usage (
  token_id     uuid PRIMARY KEY REFERENCES public.api_tokens ON DELETE CASCADE,
  minute_start timestamptz NOT NULL,
  minute_count integer NOT NULL,
  day          date NOT NULL,
  day_count    integer NOT NULL
);

CREATE TABLE public.inbox_items (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  source                text NOT NULL DEFAULT 'shortcut',
  raw_text              text,
  amount                numeric(10, 2) CONSTRAINT inbox_items_amount_check CHECK (amount IS NULL OR amount > 0),
  merchant              text,
  occurred_on           date,
  suggested_category_id uuid REFERENCES public.categories ON DELETE SET NULL,
  suggested_tag_id      uuid REFERENCES public.tags ON DELETE SET NULL,
  status                text NOT NULL DEFAULT 'pending'
                          CONSTRAINT inbox_items_status_check CHECK (status IN ('pending', 'accepted', 'dismissed')),
  transaction_id        uuid REFERENCES public.transactions ON DELETE SET NULL,
  created_at            timestamptz NOT NULL DEFAULT now(),
  reference             text, -- a receipt's reference numbers, so the same receipt is only added once
  account               text CONSTRAINT inbox_items_account_check CHECK (account IS NULL OR account ~ '^[a-z][a-z0-9_-]{0,19}$') -- which account paid
);

CREATE TABLE public.merchant_rules (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  pattern     text NOT NULL CONSTRAINT merchant_rules_pattern_check CHECK (length(trim(pattern)) > 0),
  tag_id      uuid REFERENCES public.tags ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  category_id uuid NOT NULL REFERENCES public.categories ON DELETE CASCADE,
  CONSTRAINT merchant_rules_user_id_pattern_key UNIQUE (user_id, pattern)
);

-- Statement lines already imported, so importing the same statement again adds nothing.
-- The statement file itself is never stored.
CREATE TABLE public.statement_lines (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  account        text NOT NULL CONSTRAINT statement_lines_account_check CHECK (account ~ '^[a-z][a-z0-9_-]{0,19}$'),
  fingerprint    text NOT NULL,
  posted_on      date NOT NULL,
  amount         numeric(12, 2) NOT NULL CONSTRAINT statement_lines_amount_check CHECK (amount > 0),
  direction      text NOT NULL CONSTRAINT statement_lines_direction_check CHECK (direction IN ('out', 'in')),
  description    text,
  reference      text,
  status         text NOT NULL CONSTRAINT statement_lines_status_check CHECK (status IN ('matched', 'inbox', 'set_aside')),
  transaction_id uuid REFERENCES public.transactions ON DELETE SET NULL,
  inbox_item_id  uuid REFERENCES public.inbox_items ON DELETE SET NULL,
  imported_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT statement_lines_user_id_fingerprint_key UNIQUE (user_id, fingerprint)
);

-- Log of background jobs (Settings -> Account -> Background jobs). user_id NULL = for everyone.
CREATE TABLE public.job_runs (
  id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  job     text NOT NULL CONSTRAINT job_runs_job_check CHECK (job IN ('reminders', 'auto_bills', 'backup', 'ingest')),
  ran_at  timestamptz NOT NULL DEFAULT now(),
  ok      boolean NOT NULL,
  detail  text,
  user_id uuid REFERENCES auth.users ON DELETE CASCADE
);

-- --------------------------------------------------------
-- 2. Indexes
-- --------------------------------------------------------
CREATE INDEX idx_transactions_user_date       ON public.transactions (user_id, date);
CREATE INDEX idx_categories_user              ON public.categories (user_id);
CREATE INDEX idx_tags_user                    ON public.tags (user_id);
CREATE UNIQUE INDEX categories_user_role_key  ON public.categories (user_id, role) WHERE role IS NOT NULL;
CREATE UNIQUE INDEX tags_user_role_key        ON public.tags (user_id, role) WHERE role IS NOT NULL;
CREATE INDEX idx_goal_contributions_goal      ON public.goal_contributions (goal_id);
CREATE INDEX idx_push_subscriptions_user      ON public.push_subscriptions (user_id);
CREATE INDEX idx_savings_accounts_user        ON public.savings_accounts (user_id);
CREATE INDEX idx_savings_balances_user_month  ON public.savings_balances (user_id, month);
CREATE INDEX idx_api_tokens_user              ON public.api_tokens (user_id);
CREATE INDEX idx_inbox_items_user_status      ON public.inbox_items (user_id, status, created_at);
CREATE INDEX idx_inbox_items_user_reference   ON public.inbox_items (user_id, reference) WHERE reference IS NOT NULL;
CREATE INDEX idx_job_runs_job_ran_at          ON public.job_runs (job, ran_at DESC);
CREATE INDEX idx_statement_lines_user_account_date ON public.statement_lines (user_id, account, posted_on);

-- --------------------------------------------------------
-- 3. Row-Level Security: each account sees and changes only its own rows, and a row can only
--    point at the same account's categories, tags, goals and savings accounts.
-- --------------------------------------------------------
ALTER TABLE public.user_profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_savings    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_contributions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_sentinel ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.budgets            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_settings  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminder_log       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_accounts   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.savings_balances   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_tokens         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_token_usage    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inbox_items        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merchant_rules     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_runs           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.statement_lines    ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner manages profile" ON public.user_profiles FOR ALL TO authenticated
  USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "Owner manages categories" ON public.categories FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Owner manages tags" ON public.tags FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM categories c WHERE c.id = tags.category_id AND c.user_id = auth.uid()));

CREATE POLICY "Owner manages transactions" ON public.transactions FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM categories c WHERE c.id = transactions.category_id AND c.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM tags t WHERE t.id = transactions.tag_id AND t.user_id = auth.uid()));

CREATE POLICY "Owner manages savings" ON public.monthly_savings FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Owner manages goals" ON public.goals FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Owner manages goal contributions" ON public.goal_contributions FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM goals g WHERE g.id = goal_contributions.goal_id AND g.user_id = auth.uid()));

CREATE POLICY "Owner manages recurring" ON public.recurring_sentinel FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM tags t WHERE t.id = recurring_sentinel.tag_id AND t.user_id = auth.uid())
    AND (goal_id IS NULL
         OR EXISTS (SELECT 1 FROM goals g WHERE g.id = recurring_sentinel.goal_id AND g.user_id = auth.uid())));

CREATE POLICY "Owner manages budgets" ON public.budgets FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM categories c WHERE c.id = budgets.category_id AND c.user_id = auth.uid()));

CREATE POLICY "Owner manages push subscriptions" ON public.push_subscriptions FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Owner manages reminder settings" ON public.reminder_settings FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Owner manages savings accounts" ON public.savings_accounts FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Owner manages savings balances" ON public.savings_balances FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM savings_accounts a WHERE a.id = savings_balances.account_id AND a.user_id = auth.uid()));

CREATE POLICY "Owner manages api tokens" ON public.api_tokens FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY "Owner manages inbox items" ON public.inbox_items FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid()
    AND (suggested_tag_id IS NULL
         OR EXISTS (SELECT 1 FROM tags t WHERE t.id = inbox_items.suggested_tag_id AND t.user_id = auth.uid()))
    AND (suggested_category_id IS NULL
         OR EXISTS (SELECT 1 FROM categories c WHERE c.id = inbox_items.suggested_category_id AND c.user_id = auth.uid()))
    AND (transaction_id IS NULL
         OR EXISTS (SELECT 1 FROM transactions x WHERE x.id = inbox_items.transaction_id AND x.user_id = auth.uid())));

CREATE POLICY "Owner manages merchant rules" ON public.merchant_rules FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid()
    AND EXISTS (SELECT 1 FROM categories c WHERE c.id = merchant_rules.category_id AND c.user_id = auth.uid())
    AND (tag_id IS NULL
         OR EXISTS (SELECT 1 FROM tags t WHERE t.id = merchant_rules.tag_id AND t.user_id = auth.uid()
                      AND t.category_id = merchant_rules.category_id)));

CREATE POLICY "Owner manages statement lines" ON public.statement_lines FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid()
    AND (transaction_id IS NULL OR EXISTS (SELECT 1 FROM transactions x WHERE x.id = statement_lines.transaction_id AND x.user_id = auth.uid()))
    AND (inbox_item_id IS NULL OR EXISTS (SELECT 1 FROM inbox_items i WHERE i.id = statement_lines.inbox_item_id AND i.user_id = auth.uid())));

CREATE POLICY "Signed-in users read job runs" ON public.job_runs FOR SELECT TO authenticated
  USING (user_id IS NULL OR user_id = auth.uid());

-- --------------------------------------------------------
-- 4. New accounts: a profile and a starter set of categories and tags
-- --------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seed_new_user(p_user uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  r     record;
  v_cat uuid;
BEGIN
  INSERT INTO public.user_profiles (id, email)
  SELECT u.id, u.email FROM auth.users u WHERE u.id = p_user
  ON CONFLICT (id) DO NOTHING;

  IF EXISTS (SELECT 1 FROM public.categories WHERE user_id = p_user) THEN
    RETURN;
  END IF;

  FOR r IN
    SELECT * FROM (VALUES
      ('Food',          ARRAY['Breakfast', 'Lunch', 'Dinner', 'Supper', 'Coffee', 'Snack', 'Groceries']),
      ('Transport',     ARRAY['Petrol', 'Parking', 'Toll', 'Grab', 'Season Parking']),
      ('Home_Bills',    ARRAY['Electric', 'Water', 'Internet', 'Phone']),
      ('Subscription',  ARRAY['Netflix', 'Spotify', 'iCloud']),
      ('Shopping',      ARRAY['Clothes', 'Household']),
      ('Health',        ARRAY['Clinic', 'Pharmacy']),
      ('Entertainment', ARRAY['Movie', 'Games']),
      ('Self_care',     ARRAY['Haircut', 'Skincare']),
      ('Own_Interest',  ARRAY['Gym', 'Books']),
      ('Others',        ARRAY['Gifts'])
    ) AS d(name, tags)
  LOOP
    INSERT INTO public.categories (user_id, name, role)
    VALUES (p_user, r.name, CASE WHEN r.name = 'Food' THEN 'food' END)
    RETURNING id INTO v_cat;

    INSERT INTO public.tags (user_id, category_id, name, role)
    SELECT p_user, v_cat, tag,
           CASE WHEN r.name = 'Food' AND lower(tag) IN ('breakfast', 'lunch', 'snack', 'dinner', 'supper')
                THEN lower(tag) END
    FROM unnest(r.tags) AS tag;
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION public.seed_new_user(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  PERFORM public.seed_new_user(NEW.id);
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- --------------------------------------------------------
-- 5. Nightly auto-add of due bills (00:05 Malaysia time), logged in job_runs
-- --------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auto_log_bills()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  today       date := (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date;
  month_start date := date_trunc('month', today)::date;
  month_end   date := (date_trunc('month', today) + interval '1 month - 1 day')::date;
  added       integer;
BEGIN
  -- One run at a time, so a manual run and the scheduled run can't double-insert.
  PERFORM pg_advisory_xact_lock(hashtext('auto_log_bills'));

  BEGIN
    INSERT INTO public.transactions (user_id, date, category_id, tag_id, amount, description, is_one_off)
    SELECT due.user_id, due.due_date, due.category_id, due.tag_id, due.amount, 'Auto-added monthly bill', false
    FROM (
      SELECT r.user_id, r.tag_id, t.category_id,
             (month_start + (LEAST(r.due_day, EXTRACT(DAY FROM month_end)::int) - 1))::date AS due_date,
             CASE WHEN r.installment_count IS NULL THEN r.expected_amount
                  ELSE LEAST(r.expected_amount, plan.need) END AS amount,
             CASE WHEN r.installment_count IS NULL
                  -- Ongoing bills: nothing logged with the tag this month yet.
                  THEN NOT EXISTS (
                    SELECT 1 FROM public.transactions x
                    WHERE x.user_id = r.user_id AND x.tag_id = r.tag_id
                      AND x.date BETWEEN month_start AND month_end)
                  -- Plans: still short this month (5 sen of rounding allowed).
                  ELSE plan.need > 0.05 END AS needed
      FROM public.recurring_sentinel r
      JOIN public.tags t ON t.id = r.tag_id
      LEFT JOIN LATERAL (
        -- Still to pay this month: the monthly amount, minus anything paid ahead in earlier months,
        -- minus what's been paid this month. A month missed earlier isn't added on top.
        SELECT r.expected_amount
                 - GREATEST(0, paid.before - r.expected_amount * LEAST(r.installment_count, GREATEST(0,
                     (EXTRACT(YEAR FROM month_start) * 12 + EXTRACT(MONTH FROM month_start))::int
                       - (EXTRACT(YEAR FROM r.start_month) * 12 + EXTRACT(MONTH FROM r.start_month))::int)))
                 - paid.this_month AS need
        FROM (
          -- Payments toward the plan: its tag, from the month before the first payment.
          SELECT COALESCE(sum(x.amount) FILTER (WHERE x.date < month_start), 0) AS before,
                 COALESCE(sum(x.amount) FILTER (WHERE x.date BETWEEN month_start AND month_end), 0) AS this_month
          FROM public.transactions x
          WHERE x.user_id = r.user_id AND x.tag_id = r.tag_id
            AND x.date >= (r.start_month - interval '1 month')::date
        ) paid
      ) plan ON r.installment_count IS NOT NULL
      WHERE r.is_active AND r.auto_log
        AND r.expected_amount IS NOT NULL AND r.due_day IS NOT NULL
        -- Instalment plans: only from the first payment month to the last.
        AND (r.installment_count IS NULL
             OR (month_start >= r.start_month
                 AND month_start < (r.start_month + make_interval(months => r.installment_count))::date))
    ) due
    WHERE due.due_date <= today AND due.needed;
    GET DIAGNOSTICS added = ROW_COUNT;
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO public.job_runs (job, ok, detail) VALUES ('auto_bills', false, left(SQLERRM, 300));
    RETURN 0;
  END;

  INSERT INTO public.job_runs (job, ok) VALUES ('auto_bills', true);
  DELETE FROM public.job_runs WHERE ran_at < now() - interval '90 days';
  RETURN added;
END;
$function$;

REVOKE ALL ON FUNCTION public.auto_log_bills() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'auto-log-monthly-bills';
SELECT cron.schedule('auto-log-monthly-bills', '5 16 * * *', 'SELECT public.auto_log_bills()'); -- 16:05 UTC

-- --------------------------------------------------------
-- 6. /api/ingest: token lookup and rate-limit count in one call
-- --------------------------------------------------------
CREATE OR REPLACE FUNCTION public.ingest_check(p_token_hash text)
 RETURNS TABLE(tok_id uuid, owner_id uuid, is_revoked boolean, sent_this_minute integer, sent_today integer)
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  tok      public.api_tokens;
  this_min timestamptz := date_trunc('minute', now());
  today    date := (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date;
  usage    public.api_token_usage;
BEGIN
  SELECT * INTO tok FROM public.api_tokens t WHERE t.token_hash = p_token_hash;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  IF tok.revoked_at IS NOT NULL THEN
    RETURN QUERY SELECT tok.id, tok.user_id, true, 0, 0;
    RETURN;
  END IF;

  INSERT INTO public.api_token_usage AS u (token_id, minute_start, minute_count, day, day_count)
  VALUES (tok.id, this_min, 1, today, 1)
  ON CONFLICT (token_id) DO UPDATE SET
    minute_count = CASE WHEN u.minute_start = this_min THEN u.minute_count + 1 ELSE 1 END,
    minute_start = this_min,
    day_count    = CASE WHEN u.day = today THEN u.day_count + 1 ELSE 1 END,
    day          = today
  RETURNING u.* INTO usage;

  UPDATE public.api_tokens SET last_used_at = now() WHERE id = tok.id;
  RETURN QUERY SELECT tok.id, tok.user_id, false, usage.minute_count, usage.day_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.ingest_check(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ingest_check(text) TO service_role;

-- Check: every table should show rls = true.
SELECT relname AS table_name, relrowsecurity AS rls
FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
ORDER BY relname;
