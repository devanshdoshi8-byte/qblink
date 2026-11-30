-- Safe lookup for an already-queued visitor by queue_id (or restaurant parent) + phone
CREATE OR REPLACE FUNCTION public.find_active_queue_visitor(
  p_queue_id uuid,
  p_phone text
)
RETURNS TABLE(
  id uuid,
  queue_id uuid,
  token_number int,
  status text,
  joined_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone text;
BEGIN
  v_phone := NULLIF(btrim(coalesce(p_phone, '')), '');
  IF v_phone IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT qv.id, qv.queue_id, qv.token_number, qv.status, qv.joined_at
  FROM public.queue_visitors qv
  LEFT JOIN public.queues q ON q.id = qv.queue_id
  WHERE (qv.queue_id = p_queue_id OR q.parent_queue_id = p_queue_id)
    AND qv.phone = v_phone
    AND qv.status IN ('waiting', 'checked_in', 'called', 'serving')
  ORDER BY qv.joined_at DESC
  LIMIT 1;
END;
$$;

GRANT EXECUTE ON FUNCTION public.find_active_queue_visitor(uuid, text) TO anon, authenticated;
