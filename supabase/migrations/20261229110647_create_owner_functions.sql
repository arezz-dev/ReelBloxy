/*
# Owner functions: claim plan row, grant plans, manage AI key, count usage (retry: fixed ambiguous email)

1. New Functions (SECURITY DEFINER, search_path pinned, owner checked via app_metadata)
- `is_owner()` — caller's raw_app_meta_data->>'role' = 'owner'.
- `claim_plan_row()` — inserts own plans row if missing; returns plan info + monthly usage.
- `grant_plan(p_email, p_plan)` — owner only. Sets a user's tier by email.
- `set_ai_key(p_key)` / `get_ai_key()` — owner only. Store/read the AI API key.
- `record_video_use()` — records one video made; returns remaining allowance this period.

2. Security
- EXECUTE revoked from PUBLIC/anon on all; granted to authenticated (owner ones check is_owner() in the body).
- All table/column references schema-qualified; RETURN columns aliased to avoid ambiguity.
*/

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT (au.raw_app_meta_data->>'role') = 'owner'
     FROM auth.users au WHERE au.id = auth.uid()),
  false);
$$;

CREATE OR REPLACE FUNCTION public.claim_plan_row()
RETURNS TABLE (plan text, videos_per_month int, period_start timestamptz, used int, user_email text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid := auth.uid();
  v_email text;
  v_period timestamptz;
  v_used int;
BEGIN
  IF v_id IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  SELECT au.email INTO v_email FROM auth.users au WHERE au.id = v_id;

  INSERT INTO public.plans (id, email)
  VALUES (v_id, v_email)
  ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email
  WHERE public.plans.email IS DISTINCT FROM EXCLUDED.email;

  SELECT pl.period_start INTO v_period FROM public.plans pl WHERE pl.id = v_id;
  IF v_period < now() - interval '1 month' THEN
    UPDATE public.plans SET period_start = now() WHERE id = v_id;
    v_period := now();
  END IF;

  SELECT count(*) INTO v_used FROM public.usage us
  WHERE us.user_id = v_id AND us.created_at >= v_period;

  RETURN QUERY
  SELECT pl.plan, pl.videos_per_month, pl.period_start, v_used::int, pl.email
  FROM public.plans pl WHERE pl.id = v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.grant_plan(p_email text, p_plan text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
  v_count int;
BEGIN
  IF NOT public.is_owner() THEN RAISE EXCEPTION 'Not authorized'; END IF;
  IF p_plan NOT IN ('free','pro','ultra') THEN RAISE EXCEPTION 'Invalid plan'; END IF;

  SELECT au.id INTO v_id FROM auth.users au WHERE lower(au.email) = lower(p_email);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_id IS NULL THEN RAISE EXCEPTION 'No user with that email has signed up yet'; END IF;

  UPDATE public.plans
  SET plan = p_plan,
      videos_per_month = CASE p_plan WHEN 'pro' THEN 50 WHEN 'ultra' THEN 120 ELSE 5 END,
      period_start = now(),
      granted_at = now(),
      email = p_email
  WHERE id = v_id;

  INSERT INTO public.plans (id, email, plan, videos_per_month, granted_at)
  VALUES (v_id, p_email, p_plan, CASE p_plan WHEN 'pro' THEN 50 WHEN 'ultra' THEN 120 ELSE 5 END, now())
  ON CONFLICT (id) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_ai_key(p_key text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_owner() THEN RAISE EXCEPTION 'Not authorized'; END IF;
  INSERT INTO public.app_settings (id, ai_api_key, updated_at)
  VALUES (1, nullif(p_key,''), now())
  ON CONFLICT (id) DO UPDATE SET ai_api_key = nullif(p_key,''), updated_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.get_ai_key()
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_owner() THEN RAISE EXCEPTION 'Not authorized'; END IF;
  RETURN (SELECT st.ai_api_key FROM public.app_settings st WHERE st.id = 1);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_video_use()
RETURNS TABLE (plan text, videos_per_month int, used int, remaining int)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid := auth.uid();
  v_period timestamptz;
  v_used int;
BEGIN
  IF v_id IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;

  INSERT INTO public.plans (id) VALUES (v_id) ON CONFLICT (id) DO NOTHING;

  SELECT pl.period_start INTO v_period FROM public.plans pl WHERE pl.id = v_id;
  IF v_period < now() - interval '1 month' THEN
    UPDATE public.plans SET period_start = now() WHERE id = v_id;
    v_period := now();
  END IF;

  INSERT INTO public.usage (user_id) VALUES (v_id);
  SELECT count(*) INTO v_used FROM public.usage us WHERE us.user_id = v_id AND us.created_at >= v_period;

  RETURN QUERY
  SELECT pl.plan, pl.videos_per_month, v_used::int, greatest(pl.videos_per_month - v_used, 0)::int
  FROM public.plans pl WHERE pl.id = v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.is_owner() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.claim_plan_row() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.grant_plan(text, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.set_ai_key(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_ai_key() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.record_video_use() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_plan_row() TO authenticated;
GRANT EXECUTE ON FUNCTION public.grant_plan(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_ai_key(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_ai_key() TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_video_use() TO authenticated;
