-- Server-side SMS OTP password reset storage and phone-to-auth-user lookup.
-- Locked down with RLS (no public policies; accessed only by service_role in Edge Functions).

CREATE TABLE IF NOT EXISTS public.sms_password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_digits text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  otp_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sms_password_resets_phone_created
  ON public.sms_password_resets (phone_digits, created_at DESC);

ALTER TABLE public.sms_password_resets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.sms_password_resets FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.find_auth_user_by_phone(p_digits text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_clean text;
  v_last10 text;
  v_user_id uuid;
BEGIN
  v_clean := regexp_replace(coalesce(p_digits, ''), '\D', '', 'g');
  IF length(v_clean) < 10 THEN
    RETURN NULL;
  END IF;
  v_last10 := right(v_clean, 10);

  -- 1. Match synthetic phone-auth email (phone_91XXXXXXXXXX@qblink.user or phone_XXXXXXXXXX@qblink.user)
  --    or auth.users.phone
  SELECT u.id INTO v_user_id
  FROM auth.users u
  WHERE lower(u.email) IN (
    'phone_91' || v_last10 || '@qblink.user',
    'phone_' || v_last10 || '@qblink.user',
    'phone_' || v_clean || '@qblink.user'
  )
     OR right(regexp_replace(coalesce(u.phone, ''), '\D', '', 'g'), 10) = v_last10
  ORDER BY u.created_at DESC
  LIMIT 1;

  IF v_user_id IS NOT NULL THEN
    RETURN v_user_id;
  END IF;

  -- 2. Fallback to customer_profiles.phone
  SELECT cp.user_id INTO v_user_id
  FROM public.customer_profiles cp
  WHERE right(regexp_replace(coalesce(cp.phone, ''), '\D', '', 'g'), 10) = v_last10
  ORDER BY cp.created_at DESC
  LIMIT 1;

  RETURN v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.find_auth_user_by_phone(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_auth_user_by_phone(text) TO service_role;
