-- ========================================================
-- A reminder for payments waiting in the Inbox ("3 payments waiting in your Inbox"), on by default,
-- switchable in Settings → Reminders.
-- Run once in the Supabase SQL Editor, after 2026-09-29_reminders.sql. Safe to re-run.
-- ========================================================

ALTER TABLE public.reminder_settings ADD COLUMN IF NOT EXISTS inbox boolean NOT NULL DEFAULT true;

-- Check: the column exists.
SELECT column_name, data_type, column_default FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'reminder_settings' AND column_name = 'inbox';
