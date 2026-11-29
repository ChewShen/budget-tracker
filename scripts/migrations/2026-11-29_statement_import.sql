-- ========================================================
-- Statement import: bank and e-wallet statements matched against what's already logged.
--   1. statement_lines: one row per statement line already seen, so importing the same statement
--      again adds nothing. The statement file itself is never stored.
--   2. transactions and inbox_items get the account that paid (e.g. "tng", "ryt", "publicbank"),
--      and transactions a reference and source, so later matches can be exact.
-- Run once in the Supabase SQL Editor, after 2026-10-03_inbox.sql. Safe to re-run.
-- ========================================================

-- 1. Statement lines already seen.
CREATE TABLE IF NOT EXISTS public.statement_lines (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users ON DELETE CASCADE,
  account        text NOT NULL CHECK (account ~ '^[a-z][a-z0-9_-]{0,19}$'),
  fingerprint    text NOT NULL,                                -- account, date, amount, description, balance
  posted_on      date NOT NULL,
  amount         numeric(12, 2) NOT NULL CHECK (amount > 0),
  direction      text NOT NULL CHECK (direction IN ('out', 'in')),
  description    text,
  reference      text,
  status         text NOT NULL CHECK (status IN ('matched', 'inbox', 'set_aside')),
  transaction_id uuid REFERENCES public.transactions ON DELETE SET NULL,  -- the expense it matched
  inbox_item_id  uuid REFERENCES public.inbox_items ON DELETE SET NULL,   -- or the Inbox item it became
  imported_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_statement_lines_user_account_date
  ON public.statement_lines (user_id, account, posted_on);

-- 2. Which account paid, and where an expense came from.
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS reference text;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS source text
  CHECK (source IS NULL OR source ~ '^[a-z][a-z0-9_-]{0,19}$');
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS account text
  CHECK (account IS NULL OR account ~ '^[a-z][a-z0-9_-]{0,19}$');
ALTER TABLE public.inbox_items ADD COLUMN IF NOT EXISTS account text
  CHECK (account IS NULL OR account ~ '^[a-z][a-z0-9_-]{0,19}$');

-- 3. Owner-only, and a line can only point at the same account's expenses and Inbox items.
ALTER TABLE public.statement_lines ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner manages statement lines" ON public.statement_lines;
CREATE POLICY "Owner manages statement lines" ON public.statement_lines
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (
    user_id = auth.uid()
    AND (transaction_id IS NULL OR EXISTS (SELECT 1 FROM public.transactions x WHERE x.id = transaction_id AND x.user_id = auth.uid()))
    AND (inbox_item_id IS NULL OR EXISTS (SELECT 1 FROM public.inbox_items i WHERE i.id = inbox_item_id AND i.user_id = auth.uid()))
  );

-- Check: the table has RLS on, and the new columns exist.
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' AND tablename = 'statement_lines';
SELECT table_name, column_name FROM information_schema.columns
WHERE table_schema = 'public' AND column_name IN ('reference', 'source', 'account')
  AND table_name IN ('transactions', 'inbox_items') ORDER BY 1, 2;
