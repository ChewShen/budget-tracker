-- ========================================================
-- A rate limit on /api/ingest: each token's sends are counted per minute and per day (Malaysia
-- time), and the endpoint refuses past the limit. Counts every send with a valid token, also the
-- ones skipped as repeats, so an automation stuck in a loop is stopped too.
-- Run once in the Supabase SQL Editor, after 2026-10-03_inbox.sql. Safe to re-run.
-- Until it's run, the endpoint works as before, without the limit.
-- ========================================================

-- This minute's and today's sends per token. RLS on and no policies: only the service role
-- (the endpoint) reads and writes it.
CREATE TABLE IF NOT EXISTS public.api_token_usage (
  token_id     uuid PRIMARY KEY REFERENCES public.api_tokens ON DELETE CASCADE,
  minute_start timestamptz NOT NULL,
  minute_count integer NOT NULL,
  day          date NOT NULL,
  day_count    integer NOT NULL
);
ALTER TABLE public.api_token_usage ENABLE ROW LEVEL SECURITY;

-- The token lookup and the count in one call: finds the token by its hash, and for a token that
-- isn't revoked, counts this send and marks the token used. No row back = unknown token.
-- The endpoint compares the counts with its limits.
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

-- Check: the table has RLS on, and only the service role can run the check.
SELECT relname AS table_name, relrowsecurity AS rls FROM pg_class WHERE oid = 'public.api_token_usage'::regclass;
SELECT has_function_privilege('authenticated', 'public.ingest_check(text)', 'EXECUTE') AS users_can_run,
       has_function_privilege('service_role', 'public.ingest_check(text)', 'EXECUTE') AS server_can_run;
