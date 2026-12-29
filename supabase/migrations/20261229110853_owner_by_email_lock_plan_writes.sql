/*
# Owner by email, locked-down plan writes

1. Functions changed
- `is_owner()`: also true for the site owner's email (xxliamlimey@gmail.com), so the owner panel works right after they sign up with that email — no manual database step needed.

2. Security changes
- `plans` UPDATE policy now only checks that the row belongs to the caller.
- Column privileges: authenticated users may update ONLY the `discord` column of their plan row. The plan tier, monthly allowance and period columns are not writable by users at all — only the owner `grant_plan` function can change them.

3. Notes
- Users can store the Discord username they plan to contact from, which the owner sees when granting.
*/

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql STABLE
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT (au.raw_app_meta_data->>'role') = 'owner'
        OR lower(au.email) = 'xxliamlimey@gmail.com'
     FROM auth.users au WHERE au.id = auth.uid()),
  false);
$$;

DROP POLICY IF EXISTS "plans_update_own" ON public.plans;
CREATE POLICY "plans_update_own" ON public.plans FOR UPDATE
TO authenticated USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

REVOKE UPDATE ON public.plans FROM authenticated;
GRANT UPDATE (discord) ON public.plans TO authenticated;
