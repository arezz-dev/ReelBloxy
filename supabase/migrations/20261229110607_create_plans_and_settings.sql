/*
# Create plans, usage, and settings tables

1. New Tables
- `plans`: one row per signed-in user. Plan tier (free/pro/ultra), monthly video allowance, Discord name, period start.
- `usage`: one row per video a user makes, for monthly counting.
- `app_settings`: single-row table holding the AI API key (owner-set, service-role read).

2. Security
- RLS on all three.
- plans/usage: authenticated own-row CRUD only. anon: none.
- app_settings: no direct client access at all.

3. Notes
- Owner is identified by app_metadata.role = 'owner' on their auth.users row.
*/

CREATE TABLE IF NOT EXISTS public.plans (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free','pro','ultra')),
  discord text,
  videos_per_month int NOT NULL DEFAULT 5 CHECK (videos_per_month IN (5,50,120)),
  period_start timestamptz NOT NULL DEFAULT now(),
  granted_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.app_settings (
  id int PRIMARY KEY CHECK (id = 1),
  ai_api_key text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (id) VALUES (1) ON CONFLICT DO NOTHING;

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.plans TO authenticated;
GRANT SELECT, INSERT ON public.usage TO authenticated;

DROP POLICY IF EXISTS "plans_select_own" ON public.plans;
CREATE POLICY "plans_select_own" ON public.plans FOR SELECT
TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "plans_insert_own" ON public.plans;
CREATE POLICY "plans_insert_own" ON public.plans FOR INSERT
TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "plans_update_own" ON public.plans;
CREATE POLICY "plans_update_own" ON public.plans FOR UPDATE
TO authenticated USING (auth.uid() = id)
WITH CHECK (auth.uid() = id AND plan = 'free' AND videos_per_month = 5);

DROP POLICY IF EXISTS "usage_select_own" ON public.usage;
CREATE POLICY "usage_select_own" ON public.usage FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "usage_insert_own" ON public.usage;
CREATE POLICY "usage_insert_own" ON public.usage FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

REVOKE ALL ON public.app_settings FROM anon, authenticated;
