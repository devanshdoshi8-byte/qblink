-- CalmFlow Mode: Strictly additive migration (existing live pilots stay untouched with calm_flow_enabled = false)

ALTER TABLE public.queues
  ADD COLUMN IF NOT EXISTS calm_flow_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS emergency_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS emergency_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS emergency_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS emergency_reason text,
  ADD COLUMN IF NOT EXISTS break_active boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS break_started_at timestamptz;

ALTER TABLE public.queue_visitors
  ADD COLUMN IF NOT EXISTS pass_code text,
  ADD COLUMN IF NOT EXISTS patients_count integer NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS public.queue_emergency_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id uuid NOT NULL REFERENCES public.queues(id) ON DELETE CASCADE,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  action text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.queue_emergency_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner or admin can view queue emergency logs" ON public.queue_emergency_logs;
CREATE POLICY "Owner or admin can view queue emergency logs"
  ON public.queue_emergency_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = queue_emergency_logs.business_id AND b.owner_id = auth.uid()
    )
    OR public.is_admin()
  );

-- Update public view: strictly omit PII (full names, phones, priority_reason, is_priority)
CREATE OR REPLACE VIEW public.queue_visitors_public AS
SELECT
  id,
  queue_id,
  token_number,
  status,
  joined_at,
  called_at,
  is_priority,
  pass_code,
  patients_count
FROM public.queue_visitors
WHERE session_id IS NULL;

-- Unambiguous 2-char pass code generator (excludes 0, O, 1, I, L)
CREATE OR REPLACE FUNCTION public.generate_calmflow_pass_code(p_queue_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ';
  v_digits constant text := '23456789';
  v_code text;
  v_attempt integer := 0;
BEGIN
  LOOP
    v_attempt := v_attempt + 1;
    v_code := substr(v_letters, 1 + floor(random() * length(v_letters))::int, 1)
           || substr(v_digits, 1 + floor(random() * length(v_digits))::int, 1);
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.queue_visitors
      WHERE queue_id = p_queue_id
        AND pass_code = v_code
        AND status IN ('waiting', 'called')
    ) OR v_attempt >= 25;
  END LOOP;
  RETURN v_code;
END;
$function$;

CREATE OR REPLACE FUNCTION public.toggle_calmflow_mode(p_queue_id uuid, p_enabled boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_owner uuid;
BEGIN
  SELECT b.owner_id INTO v_owner
  FROM public.queues q
  JOIN public.businesses b ON b.id = q.business_id
  WHERE q.id = p_queue_id;

  IF v_owner IS NULL THEN RAISE EXCEPTION 'queue not found'; END IF;
  IF v_owner IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  UPDATE public.queues
  SET calm_flow_enabled = p_enabled, updated_at = now()
  WHERE id = p_queue_id;

  RETURN p_enabled;
END;
$function$;

CREATE OR REPLACE FUNCTION public.extend_calmflow_emergency(p_queue_id uuid, p_minutes integer DEFAULT 10)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_owner uuid;
  v_biz uuid;
  v_expires timestamptz;
BEGIN
  SELECT b.owner_id, q.business_id INTO v_owner, v_biz
  FROM public.queues q
  JOIN public.businesses b ON b.id = q.business_id
  WHERE q.id = p_queue_id;

  IF v_owner IS NULL THEN RAISE EXCEPTION 'queue not found'; END IF;
  IF v_owner IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  v_expires := GREATEST(COALESCE((SELECT emergency_expires_at FROM public.queues WHERE id = p_queue_id), now()), now())
             + make_interval(mins => GREATEST(1, LEAST(p_minutes, 60)));

  UPDATE public.queues
  SET emergency_active = true, emergency_expires_at = v_expires, updated_at = now()
  WHERE id = p_queue_id;

  INSERT INTO public.queue_emergency_logs (queue_id, business_id, action, reason)
  VALUES (p_queue_id, v_biz, 'extended_10m', '+' || p_minutes || 'm');

  RETURN v_expires;
END;
$function$;

CREATE OR REPLACE FUNCTION public.resume_calmflow_normal(p_queue_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_owner uuid;
  v_biz uuid;
BEGIN
  SELECT b.owner_id, q.business_id INTO v_owner, v_biz
  FROM public.queues q
  JOIN public.businesses b ON b.id = q.business_id
  WHERE q.id = p_queue_id;

  IF v_owner IS NULL THEN RAISE EXCEPTION 'queue not found'; END IF;
  IF v_owner IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  UPDATE public.queues
  SET
    emergency_active = false,
    emergency_started_at = NULL,
    emergency_expires_at = NULL,
    emergency_reason = NULL,
    break_active = false,
    break_started_at = NULL,
    updated_at = now()
  WHERE id = p_queue_id;

  INSERT INTO public.queue_emergency_logs (queue_id, business_id, action)
  VALUES (p_queue_id, v_biz, 'resumed');
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_calmflow_break(p_queue_id uuid, p_active boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_owner uuid;
BEGIN
  SELECT b.owner_id INTO v_owner
  FROM public.queues q
  JOIN public.businesses b ON b.id = q.business_id
  WHERE q.id = p_queue_id;

  IF v_owner IS NULL THEN RAISE EXCEPTION 'queue not found'; END IF;
  IF v_owner IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  UPDATE public.queues
  SET
    break_active = p_active,
    break_started_at = CASE WHEN p_active THEN now() ELSE NULL END,
    updated_at = now()
  WHERE id = p_queue_id;

  RETURN p_active;
END;
$function$;

-- Update add_emergency_visitor to also set CalmFlow emergency flags + log audit entry
CREATE OR REPLACE FUNCTION public.add_emergency_visitor(
  p_queue_id uuid,
  p_visitor_name text DEFAULT 'Emergency Patient',
  p_reason text DEFAULT NULL,
  p_call_now boolean DEFAULT true
)
RETURNS TABLE(id uuid, token_number integer, visitor_name text, status text, is_priority boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_status text;
  v_owner uuid;
  v_biz uuid;
  v_calm boolean;
  v_next_token integer;
  v_id uuid;
  v_clean_name text;
  v_clean_reason text;
  v_row_status text;
  v_pass_code text;
BEGIN
  SELECT q.status, b.owner_id, q.business_id, COALESCE(q.calm_flow_enabled, false), COALESCE(q.next_token, 1)
    INTO v_status, v_owner, v_biz, v_calm, v_next_token
  FROM public.queues q
  JOIN public.businesses b ON b.id = q.business_id
  WHERE q.id = p_queue_id
  FOR UPDATE OF q;

  IF v_status IS NULL THEN RAISE EXCEPTION 'queue not found'; END IF;
  IF v_owner IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  IF v_status = 'paused' THEN
    UPDATE public.queues SET status = 'active', updated_at = now() WHERE public.queues.id = p_queue_id;
  END IF;

  v_clean_name := COALESCE(NULLIF(trim(p_visitor_name), ''), 'Emergency Patient');
  v_clean_reason := NULLIF(left(trim(COALESCE(p_reason, '')), 120), '');
  v_pass_code := CASE WHEN v_calm THEN public.generate_calmflow_pass_code(p_queue_id) ELSE NULL END;

  IF p_call_now THEN
    UPDATE public.queue_visitors SET status = 'waiting' WHERE queue_id = p_queue_id AND status = 'called';
    v_row_status := 'called';
  ELSE
    v_row_status := 'waiting';
  END IF;

  INSERT INTO public.queue_visitors (
    queue_id, token_number, pass_code, visitor_name, phone, status, is_priority, priority_reason, joined_at, called_at, serving_started_at
  )
  VALUES (
    p_queue_id,
    v_next_token,
    v_pass_code,
    v_clean_name,
    NULL,
    v_row_status,
    true,
    v_clean_reason,
    now(),
    CASE WHEN p_call_now THEN now() ELSE NULL END,
    CASE WHEN p_call_now THEN now() ELSE NULL END
  )
  RETURNING public.queue_visitors.id INTO v_id;

  UPDATE public.queues
  SET
    next_token = v_next_token + 1,
    current_token = CASE WHEN p_call_now THEN v_next_token ELSE public.queues.current_token END,
    emergency_active = true,
    emergency_started_at = now(),
    emergency_expires_at = now() + interval '15 minutes',
    emergency_reason = v_clean_reason,
    break_active = false,
    updated_at = now()
  WHERE public.queues.id = p_queue_id;

  INSERT INTO public.queue_emergency_logs (queue_id, business_id, action, reason)
  VALUES (p_queue_id, v_biz, 'activated', v_clean_reason);

  id := v_id;
  token_number := v_next_token;
  visitor_name := v_clean_name;
  status := v_row_status;
  is_priority := true;
  RETURN NEXT;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.toggle_calmflow_mode(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_calmflow_mode(uuid, boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.extend_calmflow_emergency(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.extend_calmflow_emergency(uuid, integer) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.resume_calmflow_normal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resume_calmflow_normal(uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.set_calmflow_break(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_calmflow_break(uuid, boolean) TO authenticated;
