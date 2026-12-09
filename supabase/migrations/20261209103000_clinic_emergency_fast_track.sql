-- Clinic Emergency Fast-Track (Zero-QR Triage)
-- 1) Add priority columns to queue_visitors
ALTER TABLE public.queue_visitors
  ADD COLUMN IF NOT EXISTS is_priority boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS priority_reason text;

-- 2) Expose is_priority (never priority_reason or phone) in public view
CREATE OR REPLACE VIEW public.queue_visitors_public AS
SELECT
  id,
  queue_id,
  token_number,
  status,
  joined_at,
  called_at,
  is_priority
FROM public.queue_visitors
WHERE session_id IS NULL;

-- 3) Update call_next to prioritize is_priority = true ahead of routine waiting tokens
CREATE OR REPLACE FUNCTION public.call_next(p_queue_id uuid)
RETURNS TABLE(id uuid, token_number integer, visitor_name text, phone text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_status text;
  v_owner uuid;
  v_id uuid;
  v_token integer;
  v_name text;
  v_phone text;
BEGIN
  SELECT q.status, b.owner_id INTO v_status, v_owner
  FROM public.queues q
  JOIN public.businesses b ON b.id = q.business_id
  WHERE q.id = p_queue_id
  FOR UPDATE OF q;

  IF v_status IS NULL THEN
    RAISE EXCEPTION 'queue not found';
  END IF;

  IF v_owner IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  UPDATE public.queue_visitors
  SET status = 'served', served_at = COALESCE(served_at, now())
  WHERE queue_id = p_queue_id AND status = 'called';

  SELECT qv.id, qv.token_number, qv.visitor_name, qv.phone
    INTO v_id, v_token, v_name, v_phone
  FROM public.queue_visitors qv
  WHERE qv.queue_id = p_queue_id AND qv.status = 'waiting'
  ORDER BY qv.is_priority DESC, qv.token_number ASC
  LIMIT 1
  FOR UPDATE SKIP LOCKED;

  IF v_id IS NULL THEN
    UPDATE public.queues SET current_token = 0, updated_at = now()
    WHERE public.queues.id = p_queue_id;
    RETURN;
  END IF;

  UPDATE public.queue_visitors
  SET status = 'called', called_at = now(), serving_started_at = COALESCE(serving_started_at, now())
  WHERE public.queue_visitors.id = v_id;

  UPDATE public.queues
  SET current_token = v_token, updated_at = now()
  WHERE public.queues.id = p_queue_id;

  id := v_id;
  token_number := v_token;
  visitor_name := v_name;
  phone := v_phone;
  RETURN NEXT;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.call_next(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.call_next(uuid) TO authenticated;

-- 4) 1-Tap zero-QR emergency fast-track RPC for clinic staff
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
  v_next_token integer;
  v_id uuid;
  v_clean_name text;
  v_clean_reason text;
  v_row_status text;
BEGIN
  SELECT q.status, b.owner_id, COALESCE(q.next_token, 1)
    INTO v_status, v_owner, v_next_token
  FROM public.queues q
  JOIN public.businesses b ON b.id = q.business_id
  WHERE q.id = p_queue_id
  FOR UPDATE OF q;

  IF v_status IS NULL THEN
    RAISE EXCEPTION 'queue not found';
  END IF;

  IF v_owner IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  -- Auto-resume paused queue when an emergency arrives
  IF v_status = 'paused' THEN
    UPDATE public.queues
    SET status = 'active', updated_at = now()
    WHERE public.queues.id = p_queue_id;
  END IF;

  v_clean_name := COALESCE(NULLIF(trim(p_visitor_name), ''), 'Emergency Patient');
  v_clean_reason := NULLIF(left(trim(COALESCE(p_reason, '')), 120), '');

  IF p_call_now THEN
    -- Preserve any currently called routine visitor by returning them to the front of waiting
    UPDATE public.queue_visitors
    SET status = 'waiting'
    WHERE queue_id = p_queue_id AND status = 'called';
    v_row_status := 'called';
  ELSE
    v_row_status := 'waiting';
  END IF;

  INSERT INTO public.queue_visitors (
    queue_id,
    token_number,
    visitor_name,
    phone,
    status,
    is_priority,
    priority_reason,
    joined_at,
    called_at,
    serving_started_at
  )
  VALUES (
    p_queue_id,
    v_next_token,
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
    updated_at = now()
  WHERE public.queues.id = p_queue_id;

  id := v_id;
  token_number := v_next_token;
  visitor_name := v_clean_name;
  status := v_row_status;
  is_priority := true;
  RETURN NEXT;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.add_emergency_visitor(uuid, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_emergency_visitor(uuid, text, text, boolean) TO authenticated;
