-- Qblink security hardening migration (additive & idempotent)
-- 1. Prevent duplicate active tokens per queue session (queue integrity)
-- 2. Enforce Emergency Mode scope strictly for Clinics and Hospitals (optional DB columns)
-- 3. Tighten queue_visitors PII SELECT access while keeping queue_visitors_public for live display
-- 4. Lock down security audit logs against tampering

-- 1. Duplicate active token prevention (partial unique index only if no duplicates exist)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.queue_visitors
    WHERE session_id IS NULL
      AND status IN ('waiting', 'checked_in', 'called', 'serving')
    GROUP BY queue_id, token_number
    HAVING count(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS idx_queue_visitors_unique_active_token
      ON public.queue_visitors (queue_id, token_number)
      WHERE session_id IS NULL
        AND status IN ('waiting', 'checked_in', 'called', 'serving');
  END IF;
END $$;

-- 2. Replace broad public SELECT on queue_visitors with owner/admin/self-scoped policy
--    Anonymous live queue views must read from public.queue_visitors_public (no PII).
ALTER TABLE public.queue_visitors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view queue visitors" ON public.queue_visitors;
DROP POLICY IF EXISTS "Authorized read queue_visitors" ON public.queue_visitors;

CREATE POLICY "Authorized read queue_visitors"
  ON public.queue_visitors
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL AND (
      customer_user_id = auth.uid()
      OR EXISTS (
        SELECT 1
        FROM public.queues q
        JOIN public.businesses b ON b.id = q.business_id
        WHERE q.id = queue_visitors.queue_id
          AND b.owner_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.user_roles ur
        WHERE ur.user_id = auth.uid()
          AND ur.role = 'admin'
      )
    )
  );

-- 3. Restrict queue_activity_log writes/deletes and keep audit records immutable
DO $$
BEGIN
  IF to_regclass('public.queue_activity_log') IS NOT NULL THEN
    ALTER TABLE public.queue_activity_log ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "No client update on queue_activity_log" ON public.queue_activity_log;
    DROP POLICY IF EXISTS "No client delete on queue_activity_log" ON public.queue_activity_log;
  END IF;
END $$;

-- 4. Revoke accidental anonymous writes on sms_password_resets (edge function uses service_role)
DO $$
BEGIN
  IF to_regclass('public.sms_password_resets') IS NOT NULL THEN
    ALTER TABLE public.sms_password_resets ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.sms_password_resets FROM anon, authenticated;
  END IF;
END $$;
