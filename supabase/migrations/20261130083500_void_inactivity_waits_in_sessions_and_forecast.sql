-- Void inactivity wait-time outliers (> 60 minutes) in archived queue_sessions and forecast RPCs.

UPDATE public.queue_sessions
SET avg_wait_minutes = 0
WHERE avg_wait_minutes > 60 OR avg_wait_minutes < 0;

CREATE OR REPLACE FUNCTION public.reset_queue_for_new_day(p_queue_id uuid)
RETURNS public.queue_sessions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_business_id uuid;
  v_owner uuid;
  v_started_at timestamptz;
  v_session public.queue_sessions;
  v_total_joined int := 0;
  v_total_served int := 0;
  v_total_skipped int := 0;
  v_total_removed int := 0;
  v_total_no_show int := 0;
  v_avg_wait numeric := 0;
  v_peak_hour int;
BEGIN
  SELECT q.business_id INTO v_business_id FROM public.queues q WHERE q.id = p_queue_id FOR UPDATE;
  IF v_business_id IS NULL THEN RAISE EXCEPTION 'queue not found'; END IF;

  SELECT owner_id INTO v_owner FROM public.businesses WHERE id = v_business_id;
  IF v_owner <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'not authorized';
  END IF;

  -- Mark still-active visitors as no-show
  UPDATE public.queue_visitors
    SET status = 'no_show'
    WHERE queue_id = p_queue_id AND session_id IS NULL AND status IN ('waiting', 'called');

  -- Aggregate this session's data (voiding wait outliers > 60 min from idle gaps)
  SELECT
    count(*),
    count(*) FILTER (WHERE status = 'served'),
    count(*) FILTER (WHERE status = 'skipped'),
    count(*) FILTER (WHERE status = 'removed'),
    count(*) FILTER (WHERE status = 'no_show'),
    COALESCE(AVG(EXTRACT(EPOCH FROM (served_at - joined_at)) / 60.0)
             FILTER (
               WHERE status = 'served'
                 AND served_at IS NOT NULL
                 AND EXTRACT(EPOCH FROM (served_at - joined_at)) BETWEEN 0 AND 3600
             ), 0),
    MIN(joined_at)
  INTO v_total_joined, v_total_served, v_total_skipped, v_total_removed, v_total_no_show, v_avg_wait, v_started_at
  FROM public.queue_visitors
  WHERE queue_id = p_queue_id AND session_id IS NULL;

  SELECT EXTRACT(HOUR FROM joined_at)::int
  INTO v_peak_hour
  FROM public.queue_visitors
  WHERE queue_id = p_queue_id AND session_id IS NULL
  GROUP BY EXTRACT(HOUR FROM joined_at)
  ORDER BY count(*) DESC
  LIMIT 1;

  INSERT INTO public.queue_sessions (
    queue_id, business_id, started_at, ended_at,
    total_joined, total_served, total_skipped, total_removed, total_no_show,
    avg_wait_minutes, peak_hour
  ) VALUES (
    p_queue_id, v_business_id, COALESCE(v_started_at, now()), now(),
    v_total_joined, v_total_served, v_total_skipped, v_total_removed, v_total_no_show,
    ROUND(v_avg_wait, 2), v_peak_hour
  ) RETURNING * INTO v_session;

  -- Tag visitors with this session
  UPDATE public.queue_visitors
    SET session_id = v_session.id
    WHERE queue_id = p_queue_id AND session_id IS NULL;

  -- Reset live queue state for next day
  UPDATE public.queues
    SET current_token = 0, next_token = 1, status = 'active', updated_at = now()
    WHERE id = p_queue_id;

  RETURN v_session;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reset_queue_for_new_day(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_queue_for_new_day(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_queue_forecast(p_queue_id uuid, p_day_of_week int DEFAULT NULL)
RETURNS TABLE(
  hour int,
  day_of_week int,
  avg_joins numeric,
  avg_wait_minutes numeric,
  no_show_rate numeric,
  sample_count int,
  total_sample int,
  distinct_days int,
  confidence numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dow int;
  v_total int;
  v_days int;
BEGIN
  v_dow := COALESCE(p_day_of_week, EXTRACT(DOW FROM (now() AT TIME ZONE 'UTC'))::int);

  SELECT COUNT(*), COUNT(DISTINCT (qv.joined_at AT TIME ZONE 'UTC')::date)
    INTO v_total, v_days
  FROM public.queue_visitors qv
  WHERE qv.queue_id = p_queue_id
    AND qv.joined_at > now() - interval '60 days'
    AND EXTRACT(DOW FROM (qv.joined_at AT TIME ZONE 'UTC'))::int = v_dow;

  RETURN QUERY
  WITH hours AS (
    SELECT generate_series(0, 23) AS h
  ),
  per_day AS (
    SELECT
      EXTRACT(HOUR FROM (qv.joined_at AT TIME ZONE 'UTC'))::int AS h,
      (qv.joined_at AT TIME ZONE 'UTC')::date AS d,
      COUNT(*) AS joins,
      AVG(EXTRACT(EPOCH FROM (qv.served_at - qv.joined_at)) / 60.0)
        FILTER (
          WHERE qv.status = 'served'
            AND qv.served_at IS NOT NULL
            AND EXTRACT(EPOCH FROM (qv.served_at - qv.joined_at)) BETWEEN 0 AND 3600
        ) AS wait_min,
      AVG(CASE WHEN qv.status = 'no_show' THEN 1.0 ELSE 0.0 END) AS no_show
    FROM public.queue_visitors qv
    WHERE qv.queue_id = p_queue_id
      AND qv.joined_at > now() - interval '60 days'
      AND EXTRACT(DOW FROM (qv.joined_at AT TIME ZONE 'UTC'))::int = v_dow
    GROUP BY 1, 2
  ),
  agg AS (
    SELECT
      h.h AS hour,
      COALESCE(AVG(pd.joins), 0)::numeric AS avg_joins,
      COALESCE(AVG(pd.wait_min), 0)::numeric AS avg_wait_minutes,
      COALESCE(AVG(pd.no_show), 0)::numeric AS no_show_rate,
      COALESCE(SUM(pd.joins), 0)::int AS sample_count
    FROM hours h
    LEFT JOIN per_day pd ON pd.h = h.h
    GROUP BY h.h
  )
  SELECT
    a.hour,
    v_dow,
    ROUND(a.avg_joins, 2),
    ROUND(a.avg_wait_minutes, 2),
    ROUND(a.no_show_rate, 3),
    a.sample_count,
    COALESCE(v_total, 0),
    COALESCE(v_days, 0),
    LEAST(1.0, (COALESCE(v_days, 0)::numeric / 6.0))::numeric AS confidence
  FROM agg a
  ORDER BY a.hour;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_queue_forecast(uuid, int) TO anon, authenticated, service_role;
