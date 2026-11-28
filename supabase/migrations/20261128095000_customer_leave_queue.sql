-- Allow customers to leave a queue they joined (sets status = 'removed')
DROP POLICY IF EXISTS "Customers can leave their own queue" ON public.queue_visitors;
CREATE POLICY "Customers can leave their own queue"
ON public.queue_visitors
FOR UPDATE
TO authenticated
USING (customer_user_id IS NOT NULL AND customer_user_id = auth.uid())
WITH CHECK (customer_user_id IS NOT NULL AND customer_user_id = auth.uid() AND status = 'removed');

CREATE OR REPLACE FUNCTION public.leave_queue(p_visitor_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.queue_visitors
  SET status = 'removed'
  WHERE id = p_visitor_id
    AND status IN ('waiting', 'called')
    AND (customer_user_id IS NULL OR customer_user_id = auth.uid());

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;

REVOKE ALL ON FUNCTION public.leave_queue(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.leave_queue(uuid) TO anon, authenticated, service_role;
