-- ========================================================
-- Drops monthly_savings, the old fixed-column savings table (Main checking / GXBank / RYT / EPF)
-- that 2026-09-30_savings_accounts.sql kept as a backup. The app hasn't read it since: savings
-- live in savings_accounts and savings_balances. The weekly backups taken before this keep a copy.
-- Run once in the Supabase SQL Editor, after 2026-09-30_savings_accounts.sql. Safe to re-run.
-- Refuses, and changes nothing, if someone has savings there that were never copied over.
-- ========================================================

DO $$
BEGIN
  IF to_regclass('public.monthly_savings') IS NULL THEN
    RETURN; -- already dropped
  END IF;
  IF to_regclass('public.savings_accounts') IS NULL THEN
    RAISE EXCEPTION 'Run 2026-09-30_savings_accounts.sql first: it copies monthly_savings into savings accounts.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.monthly_savings ms
    WHERE COALESCE(ms.main_checking, 0) + COALESCE(ms.gx_bank, 0) + COALESCE(ms.ryt_bank, 0) + COALESCE(ms.epf_locked, 0) > 0
      AND NOT EXISTS (SELECT 1 FROM public.savings_accounts a WHERE a.user_id = ms.user_id)
  ) THEN
    RAISE EXCEPTION 'Someone has savings in monthly_savings but no savings accounts. Run 2026-09-30_savings_accounts.sql again to copy them, then this.';
  END IF;
  DROP TABLE public.monthly_savings;
END $$;

-- Check: should show true.
SELECT to_regclass('public.monthly_savings') IS NULL AS dropped;
