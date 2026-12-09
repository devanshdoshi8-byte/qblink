import { getOpenState } from "@/lib/operatingHours";
import { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useSearchParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Clock, Users, CheckCircle, Loader2, Activity, RefreshCw, UserCircle2, AlertCircle, ArrowLeft, BellRing, Lightbulb, Zap, LogOut, Coffee } from "lucide-react";
import {
  CALMFLOW_TEXT,
  CalmFlowLang,
  computeCalmFlowEtaWindow,
  formatDisplayCode,
  generateCalmFlowPassCode,
} from "@/lib/calmFlow";
import logo from "@/assets/qblink-logo.png";
import AIAssistant from "@/components/AIAssistant";
import TrustPrivacyCard from "@/components/TrustPrivacyCard";
import FounderContact from "@/components/FounderContact";
import PrefillNotice from "@/components/PrefillNotice";
import SEO from "@/components/SEO";
import LiveWaitingExperience from "@/components/LiveWaitingExperience";
import BusinessStatusBanner from "@/components/BusinessStatusBanner";
import DynamicWelcomeHeader from "@/components/queue/DynamicWelcomeHeader";
import BusinessHighlightsCard from "@/components/queue/BusinessHighlightsCard";
import LiveActivityFeed from "@/components/queue/LiveActivityFeed";
import QueueTimeline from "@/components/queue/QueueTimeline";
import ContextualTips from "@/components/queue/ContextualTips";
import { useCustomerQueueIntel } from "@/hooks/useCustomerQueueIntel";
import { useRollingWaitEstimate } from "@/hooks/useRollingWaitEstimate";
import { notificationService } from "@/lib/notifications/notificationService";
import { GraceStatus, calculateGraceExpiry, canRequestGrace } from "@/lib/arrivalGraceEngine";
import { getServicesForQueue, ServiceDefinition } from "@/lib/serviceDefinitions";
import { WaitAndExplore } from "@/components/customer/WaitAndExplore";
import QueueForecast from "@/components/QueueForecast";
import SaveBusinessButton from "@/components/SaveBusinessButton";
import SuccessCelebration from "@/components/SuccessCelebration";
import { hapticJoin, hapticRefresh, hapticSuccess } from "@/lib/haptics";
import { clearActiveToken, getActiveTokenByPhone, getActiveTokenForQueue, saveActiveToken } from "@/lib/activeTokenStorage";
import { useTheme } from "@/hooks/useTheme";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { QueueStatusEmptyState } from "@/components/queue/QueueStatusEmptyState";
import { computeAheadWithPriority } from "@/lib/emergencyQueue";
import { SpotlightCard, Counter, SpecularButton } from "@/components/reactbits";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/hooks/useAuth";
import { logEngagement } from "@/lib/receptionImpact";
import { resumePausedQueue } from "@/lib/resumePausedQueue";
import { useLayoutMode } from "@/components/layout/ResponsiveShell";
import { attachTurnAudioUnlockListeners, playTurnReadyChime, unlockTurnAudio } from "@/lib/turnSound";

interface QueueInfo {
  id: string;
  name: string;
  status: string;
  estimated_service_time: number | null;
  current_token: number | null;
  next_token: number | null;
  note: string | null;
  queue_type?: string | null;
  table_config?: any;
  party_sizes?: number[] | null;
  party_size_mode?: string | null;
  business_id?: string | null;
  parent_queue_id?: string | null;
  table_size?: number | null;
  seating_policy?: string | null;
  calm_flow_enabled?: boolean | null;
  emergency_active?: boolean | null;
  break_active?: boolean | null;
}

interface BusinessFlags {
  remote_joining_enabled: boolean;
  show_live_queue_info: boolean;
}

const JoinQueue = () => {
  const { theme } = useTheme();
  const layoutMode = useLayoutMode();
  const isMobileLayout = layoutMode === "mobile";
  const { queueId } = useParams<{ queueId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const goBack = () => {
    if (window.history.length > 1) navigate(-1);
    else navigate("/customer-dashboard");
  };

  const requiredFieldsIncomplete = () => {
    if (joined || !queue) return false;
    const isRestaurant = (queue as any).queue_type === "restaurant";
    if (isRestaurant) {
      const sizes = deriveJoinPartySizes(queue);
      if (!sizes.length || !sizes.includes(partySize)) return true;
    }
    if (!hasCustomerProfile) {
      return !visitorName.trim() || !phone.trim();
    }
    return false;
  };

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("qblink:switchedQueue");
      if (!raw) return;
      const { queueId: qid, queueName } = JSON.parse(raw);
      if (qid === queueId) {
        toast.success(`You're now in ${queueName}`, {
          description: "Confirm your details to grab your token.",
        });
      }
      sessionStorage.removeItem("qblink:switchedQueue");
    } catch {}
  }, [queueId]);

  const [profileLoaded, setProfileLoaded] = useState(false);
  const [hasCustomerProfile, setHasCustomerProfile] = useState(false);
  const [queue, setQueue] = useState<QueueInfo | null>(null);
  const [joined, setJoined] = useState(false);
  const [myToken, setMyToken] = useState<number | null>(null);
  const [myPassCode, setMyPassCode] = useState<string | null>(null);
  const [patientsCount, setPatientsCount] = useState<1 | 2 | 3>(1);
  const [calmLang, setCalmLang] = useState<CalmFlowLang>("en");
  const [lowestEtaMin, setLowestEtaMin] = useState<number | null>(null);
  const [aheadEffectiveCount, setAheadEffectiveCount] = useState<number>(0);
  const [myVisitorId, setMyVisitorId] = useState<string | null>(null);
  const [myStatus, setMyStatus] = useState<string>("waiting");
  const [visitorName, setVisitorName] = useState("");
  const [phone, setPhone] = useState("");
  const [waitingCount, setWaitingCount] = useState(0);
  const [aheadCount, setAheadCount] = useState<number | null>(null);
  const [hasPriorityAhead, setHasPriorityAhead] = useState(false);
  const [initialAhead, setInitialAhead] = useState<number | null>(null);
  const [nowServingToken, setNowServingToken] = useState<number | null>(null);
  const [joinedAt, setJoinedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const isOnline = useOnlineStatus();
  const [joining, setJoining] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const [showJoinSuccess, setShowJoinSuccess] = useState(false);
  const [prefilled, setPrefilled] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [showBackConfirm, setShowBackConfirm] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const prevStatusRef = useRef<string>("waiting");
  const [partySize, setPartySize] = useState<number>(2);
  // The queue we actively track live state against. For restaurants this
  // swaps to the child (table-size) queue after joining, so "Now Serving",
  // "Ahead of You" etc. reflect the correct sub-queue.
  const [activeQueueId, setActiveQueueId] = useState<string | undefined>(queueId);
  useEffect(() => { setActiveQueueId(queueId); }, [queueId]);
  const [searchParams] = useSearchParams();
  const [bizFlags, setBizFlags] = useState<BusinessFlags>({
    remote_joining_enabled: true,
    show_live_queue_info: true,
  });
  const [bizAddress, setBizAddress] = useState<string | null>(null);
  const [bizHours, setBizHours] = useState<unknown>(null);
  const openState = getOpenState(bizHours);

  // Parse QR/link query params for frictionless prefill
  const urlName = searchParams.get("name") || "";
  const urlPhone = searchParams.get("phone") || "";
  const urlAutoJoin = searchParams.get("autojoin") === "1";
  const urlSize = (() => {
    const raw = searchParams.get("size");
    const n = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  })();
  const sizeLocked = urlSize !== null;

  // UUID check — demo queues use slugs like "demo-aroma" and can't hit the DB
  const isUuid = (v: string | undefined) =>
    !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
  const isDemo = !isUuid(queueId);

  // When arriving via QR scan, hold a "restoring" gate so the join form never
  // flashes before the existing-token restore effects have had a chance to run.
  const fromQR = searchParams.get("src") === "qr";
  const hasLocalToken = !isDemo && !!queueId && !!getActiveTokenForQueue(queueId);
  const [restoring, setRestoring] = useState(() => fromQR && (!!user || hasLocalToken));
  const autoResumedRef = useRef<string | null>(null);

  // Shared read-only intel layer (one fetch + one realtime channel for all
  // the presentation enhancements below). Never used for queue calculations.
  const intel = useCustomerQueueIntel({
    queueId: activeQueueId ?? queueId ?? null,
    businessId: (queue as any)?.business_id ?? null,
    userId: user?.id ?? null,
    enabled: !isDemo,
  });

  // Feature F: Multi-Service definitions for queue
  const configuredServices = useMemo(() => {
    return getServicesForQueue((queue as any)?.settings || (queue as any)?.table_config);
  }, [queue]);
  const [selectedService, setSelectedService] = useState<ServiceDefinition | null>(null);

  // Feature E: Rolling Service Velocity Adaptive Estimation
  const rolling = useRollingWaitEstimate({
    queueId: activeQueueId ?? queueId ?? null,
    aheadCount: aheadCount ?? waitingCount,
    historicalServiceTime: selectedService?.estimatedDurationMinutes || queue?.estimated_service_time || 5,
    enabled: !isDemo,
  });

  // Feature A: "I'm 2 Minutes Away" Arrival Grace State
  const [graceStatus, setGraceStatus] = useState<GraceStatus>("none");
  const [graceExpiresAt, setGraceExpiresAt] = useState<number | null>(null);

  const handleRequestGrace = async () => {
    const ahead = aheadCount ?? waitingCount;
    if (!canRequestGrace({ aheadCount: ahead, myStatus, currentGraceStatus: graceStatus })) {
      return;
    }
    const expiry = calculateGraceExpiry(2);
    setGraceStatus("active");
    setGraceExpiresAt(expiry);
    hapticSuccess();
    toast.success("Arrival grace period activated (2 min)", {
      description: "Staff has been notified. Please proceed to the counter.",
    });
    if (myVisitorId && !isDemo) {
      try {
        await (supabase as any).rpc("log_queue_activity", {
          p_queue_id: activeQueueId ?? queueId!,
          p_visitor_id: myVisitorId,
          p_action: "arrival_grace_requested",
          p_meta: { expires_at: new Date(expiry).toISOString(), duration_minutes: 2 },
        });
      } catch {}
    }
  };

  // Feature B: Multi-stage proactive milestone notifications
  useEffect(() => {
    if (joined && myVisitorId && myToken) {
      const ahead = aheadCount ?? waitingCount;
      notificationService.evaluateQueueMilestone({
        visitorId: myVisitorId,
        tokenNumber: myToken,
        aheadCount: ahead,
        myStatus,
        businessName: queue?.name || "Qblink",
        queueName: queue?.name || "Queue",
        waitMinutes: rolling.estimatedMinutes > 0 ? rolling.estimatedMinutes : ahead * (queue?.estimated_service_time || 5),
        phone,
      });
    }
  }, [joined, myVisitorId, myToken, aheadCount, waitingCount, myStatus, queue?.name, rolling.estimatedMinutes, phone]);

  useEffect(() => {
    if (queueId) {
      fetchQueue();
      fetchWaitingCount();
    }
  }, [queueId]);

  // Prefill from previous session so the user never has to re-enter
  useEffect(() => {
    try {
      if (localStorage.getItem("qb_prefill_optout") === "1") return;
      const n = localStorage.getItem("qb_visitor_name");
      const p = localStorage.getItem("qb_visitor_phone");
      if (n) setVisitorName(n);
      if (p) setPhone(p);
      if (n || p) setPrefilled(true);
    } catch {}
  }, []);

  // Override with URL query params (highest priority — from QR / shared links)
  useEffect(() => {
    if (urlName) { setVisitorName(urlName); setPrefilled(true); }
    if (urlPhone) { setPhone(urlPhone); setPrefilled(true); }
  }, [urlName, urlPhone]);

  // If the share link locks a table size (e.g. per-child QR), pre-select it.
  useEffect(() => {
    if (urlSize) setPartySize(urlSize);
  }, [urlSize]);

  // If a customer is logged in, auto-fill from their profile and skip the form.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!user) { setProfileLoaded(true); return; }
      const { data } = await supabase
        .from("customer_profiles")
        .select("full_name, phone")
        .eq("user_id", user.id)
        .maybeSingle();
      if (cancelled) return;
      // Always treat logged-in users as having a profile. Fall back to signup
      // metadata (full_name / phone) or email when the profile row is missing,
      // and lazily create the row so it persists for next time.
      const meta: any = user.user_metadata || {};
      const emailLocal = user.email ? user.email.split("@")[0].toLowerCase() : "";
      const looksAuto = (n?: string | null) =>
        !!n && !!emailLocal && n.trim().toLowerCase() === emailLocal;
      const profileName = (data?.full_name as string) || "";
      const metaName: string = meta.full_name || meta.name || "";
      // Pick the best real name. Ignore any name that's just the email prefix
      // (those were autogenerated by older code, not entered by the user).
      let realName = "";
      if (profileName && !looksAuto(profileName)) realName = profileName;
      else if (metaName && !looksAuto(metaName)) realName = metaName;
      const fallbackPhone: string =
        (data?.phone as string) ||
        meta.phone ||
        (user as any).phone ||
        "";
      setPhone(fallbackPhone);
      if (realName) {
        setVisitorName(realName);
        setHasCustomerProfile(true);
        setPrefilled(false);
        // If profile is stale (autogenerated or missing), correct it.
        if (profileName !== realName) {
          supabase
            .from("customer_profiles")
            .upsert(
              { user_id: user.id, full_name: realName, phone: fallbackPhone || null },
              { onConflict: "user_id" }
            )
            .then(() => {});
        }
      } else {
        // No real name on file — ask the user to enter it.
        setVisitorName("");
        setHasCustomerProfile(false);
        setPrefilled(false);
      }
      setProfileLoaded(true);
    })();
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (!activeQueueId || isDemo) return;
    const channel = supabase
      .channel(`join-${activeQueueId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "queue_live_signals", filter: `queue_id=eq.${activeQueueId}` }, () => {
        fetchLiveQueueState(myToken, myVisitorId);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "queues", filter: `id=eq.${activeQueueId}` }, () => {
        fetchLiveQueueState(myToken, myVisitorId);
      })
      .subscribe();
    // Polling fallback in case realtime drops
    const poll = setInterval(() => {
      fetchLiveQueueState(myToken, myVisitorId);
    }, joined ? 5000 : 10000);
    return () => { supabase.removeChannel(channel); clearInterval(poll); };
  }, [activeQueueId, myVisitorId, myToken, joined]);

  // Restore active ticket if the signed-in customer is already in this queue
  useEffect(() => {
    if (!user?.id || !queueId || isDemo || joined) {
      if (restoring && (!user?.id || joined)) setRestoring(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: activeRows } = await (supabase as any)
        .from("queue_visitors")
        .select("id, queue_id, token_number, status, joined_at")
        .eq("customer_user_id", user.id)
        .in("status", ["waiting", "called"])
        .order("joined_at", { ascending: false });

      if (cancelled || !activeRows || activeRows.length === 0) {
        setRestoring(false);
        return;
      }

      let match = activeRows.find(
        (r) => r.queue_id === activeQueueId || r.queue_id === queueId
      );

      // Also match child table-size queues whose parent_queue_id === queueId
      if (!match) {
        const candidateIds = activeRows.map((r) => r.queue_id);
        const { data: qs } = await supabase
          .from("queues")
          .select("id, parent_queue_id")
          .in("id", candidateIds);
        const child = (qs || []).find((q: any) => q.parent_queue_id === queueId);
        if (child) {
          match = activeRows.find((r) => r.queue_id === child.id);
        }
      }

      if (cancelled) return;
      if (!match) { setRestoring(false); return; }
      setActiveQueueId(match.queue_id);
      setMyToken(match.token_number);
      setMyVisitorId(match.id);
      setMyStatus(match.status);
      setJoinedAt(new Date(match.joined_at).getTime());
      setJoined(true);
      setRestoring(false);
      fetchLiveQueueState(match.token_number, match.id);
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, queueId, activeQueueId, isDemo, joined]);

  // Restore guest / locally saved active ticket when returning to /join/:queueId
  useEffect(() => {
    if (!queueId || isDemo || joined) {
      if (restoring && joined) setRestoring(false);
      return;
    }
    const saved = getActiveTokenForQueue(queueId);
    if (!saved) {
      setRestoring(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: row } = await (supabase as any)
        .from("queue_visitors_public")
        .select("id, queue_id, token_number, status, joined_at")
        .eq("id", saved.visitorId)
        .maybeSingle();
      if (cancelled) return;
      if (row && (row.status === "waiting" || row.status === "called")) {
        const targetQid = row.queue_id || saved.activeQueueId || queueId;
        setActiveQueueId(targetQid);
        setMyToken(row.token_number ?? saved.tokenNumber);
        setMyVisitorId(row.id);
        setMyStatus(row.status);
        setJoinedAt(row.joined_at ? new Date(row.joined_at).getTime() : saved.joinedAt);
        setJoined(true);
        setRestoring(false);
        fetchLiveQueueState(row.token_number ?? saved.tokenNumber, row.id, targetQid);
      } else {
        clearActiveToken(queueId, saved.visitorId);
        setRestoring(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [queueId, isDemo, joined]);

  const refreshNow = () => {
    hapticRefresh();
    toast.success("Refreshed");
    const bizId = (queue as any)?.business_id;
    if (!isDemo) logEngagement(bizId, queueId, "refresh", myVisitorId);
    if (isDemo) {
      fetchQueue();
      fetchWaitingCount();
      return;
    }
    fetchQueue();
    fetchWaitingCount();
    if (myVisitorId) fetchLiveQueueState(myToken, myVisitorId);
  };

  // Play turn-ready chime using unlocked Web Audio API
  const playBeep = () => {
    void playTurnReadyChime();
  };

  // Trigger when status flips to "called" or turn is ready
  const turnChimedForRef = useRef<string | null>(null);
  const triggerYourTurn = () => {
    setCelebrate(true);
    playBeep();
    if (navigator.vibrate) navigator.vibrate([200, 80, 200, 80, 400]);
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        new Notification("🎉 It's your turn!", {
          body: `${queue?.name ?? "Queue"} is calling token #${myToken}. Please proceed to the counter.`,
          icon: logo,
        });
      } catch {}
    }
    setTimeout(() => setCelebrate(false), 6000);
  };

  useEffect(() => {
    attachTurnAudioUnlockListeners();
  }, []);

  // Ask for notification permission once joined
  useEffect(() => {
    if (joined && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }, [joined]);

  // Gentle success celebration when the user first joins the queue.
  useEffect(() => {
    if (!joined) return;
    setShowJoinSuccess(true);
    const t = setTimeout(() => setShowJoinSuccess(false), 2800);
    return () => clearTimeout(t);
  }, [joined]);

  // Watch myStatus transitions & aheadCount reaching 0 (turn ready)
  useEffect(() => {
    if (!joined) return;
    const key = myVisitorId || `tok-${myToken ?? ""}`;
    if (prevStatusRef.current !== "called" && myStatus === "called") {
      turnChimedForRef.current = `${key}:called`;
      triggerYourTurn();
    } else if (aheadCount === 0 && myStatus === "waiting" && turnChimedForRef.current !== `${key}:ready`) {
      turnChimedForRef.current = `${key}:ready`;
      playBeep();
      if (navigator.vibrate) navigator.vibrate([160, 60, 160]);
    }
    prevStatusRef.current = myStatus;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myStatus, aheadCount, joined]);

  const fetchQueue = async () => {
    if (isDemo) {
      const { DEMO_BUSINESSES } = await import("@/lib/demoData");
      const match = DEMO_BUSINESSES.find(b => b.id === queueId);
      setQueue({
        id: queueId!,
        name: match?.name || "Aroma Café & Bakery",
        status: match?.status || "active",
        estimated_service_time: match?.est_time || 6,
        current_token: 2,
        next_token: (match?.waiting || 5) + 3,
        note: match?.description || "Demo queue",
      });
      setNowServingToken(2);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase.from("queues").select("*").eq("id", queueId!).maybeSingle();
    if (error || !data) {
      // No silent demo fallback: a real link that fails must surface the real state.
      if (error) console.error("Qblink: queue load failed", error.message);
      setQueue(null);
      setNowServingToken(null);
      setLoading(false);
      return;
    }
    let queueData = data;
    if (queueData.status === "paused" && autoResumedRef.current !== queueData.id) {
      autoResumedRef.current = queueData.id;
      const resumed = await resumePausedQueue(queueData.id);
      if (resumed) {
        queueData = { ...queueData, status: "active" };
      }
    }
    setQueue(queueData);
    setNowServingToken(typeof queueData.current_token === "number" && queueData.current_token > 0 ? queueData.current_token : null);
    setLoading(false);
    if ((queueData as any)?.business_id) {
      logEngagement((queueData as any).business_id, queueData.id, "page_view", null, 60000);
      const { data: biz } = await supabase
        .from("businesses")
        .select("remote_joining_enabled, show_live_queue_info, address, operating_hours")
        .eq("id", (queueData as any).business_id)
        .maybeSingle();
      if (biz) {
        setBizFlags({
          remote_joining_enabled: (biz as any).remote_joining_enabled ?? true,
          show_live_queue_info: (biz as any).show_live_queue_info ?? true,
        });
        setBizAddress((biz as any).address ?? null);
        setBizHours((biz as any).operating_hours ?? null);
      }
    }
  };

  const fetchWaitingCount = async () => {
    if (isDemo) {
      const { DEMO_BUSINESSES } = await import("@/lib/demoData");
      const match = DEMO_BUSINESSES.find(b => b.id === queueId);
      setWaitingCount(match?.waiting ?? 5);
      return;
    }
    const { count, error } = await supabase
      .from("queue_visitors_public" as any)
      .select("*", { count: "exact", head: true })
      .eq("queue_id", activeQueueId ?? queueId!)
      .eq("status", "waiting");
    // Real queue: trust the live count even when it's 0. Never substitute demo numbers.
    if (error) console.error("Qblink: waiting count failed", error.message);
    setWaitingCount(typeof count === "number" ? count : 0);
  };

  const fetchMyStatus = async () => {
    if (!myVisitorId) return;
    const { data } = await (supabase as any).from("queue_visitors_public").select("status, token_number").eq("id", myVisitorId).maybeSingle();
    if (data) {
      setMyStatus(data.status as string);
      if (data.status === "called") toast.info("🔔 It's your turn! Please proceed.");
    }
  };

  const fetchLiveQueueState = async (
    tokenOverride = myToken,
    visitorIdOverride = myVisitorId,
    qidOverride?: string,
  ) => {
    const qid = qidOverride ?? activeQueueId;
    if (!qid || isDemo) {
      await fetchQueue();
      await fetchWaitingCount();
      return;
    }

    const [{ data: queueData }, { data: visitorRows }] = await Promise.all([
      supabase.from("queues").select("*").eq("id", qid).maybeSingle(),
      (supabase as any)
        .from("queue_visitors_public")
        .select("id,queue_id,token_number,status,joined_at,called_at,is_priority,pass_code,patients_count")
        .eq("queue_id", qid)
        .order("token_number", { ascending: true }),
    ]);

    if (queueData) {
      // For restaurant children keep the customer-facing name friendly.
      setQueue((prev) => ({ ...(prev as QueueInfo), ...(queueData as QueueInfo) }));
    }
    if ((queueData as any)?.business_id && visitorIdOverride) {
      logEngagement((queueData as any).business_id, qid, "status_check", visitorIdOverride, 30000);
    }

    const rows = (visitorRows || []) as Array<{
      id: string;
      token_number: number | null;
      status: string | null;
      called_at: string | null;
      is_priority?: boolean | null;
      pass_code?: string | null;
      patients_count?: number | null;
    }>;
    const waitingRows = rows.filter((v) => v.status === "waiting" && typeof v.token_number === "number");
    const firstWaitingToken = waitingRows[0]?.token_number ?? null;
    const calledToken = rows
      .filter((v) => (v.status === "called" || v.status === "serving") && typeof v.token_number === "number")
      .sort((a, b) => new Date(b.called_at || 0).getTime() - new Date(a.called_at || 0).getTime())[0]?.token_number ?? null;
    const queueCurrent = typeof queueData?.current_token === "number" && queueData.current_token > 0 ? queueData.current_token : null;
    const inferredCounterToken = typeof firstWaitingToken === "number" ? firstWaitingToken : null;
    const servingToken = queueCurrent ?? calledToken ?? inferredCounterToken;

    setNowServingToken(servingToken ?? null);
    setWaitingCount(waitingRows.length);

    const mine = visitorIdOverride ? rows.find((v) => v.id === visitorIdOverride) : null;
    if (mine?.pass_code) setMyPassCode(mine.pass_code);
    if (mine?.status) {
      setMyStatus(mine.status);
      if (["served", "skipped", "removed", "no_show"].includes(mine.status) && queueId) {
        clearActiveToken(queueId, mine.id);
      }
    }
    const token = tokenOverride ?? mine?.token_number ?? null;
    if (typeof token === "number") {
      if (mine?.status && mine.status !== "waiting") {
        setAheadCount(0);
        setAheadEffectiveCount(0);
        setHasPriorityAhead(false);
      } else {
        const { ahead, hasPriorityAhead: priorityAhead } = computeAheadWithPriority(
          rows.map((r) => ({ ...r, status: r.status || "waiting" })),
          token,
          visitorIdOverride
        );
        const effAhead = waitingRows
          .filter((r) => {
            if (r.id === visitorIdOverride) return false;
            if (mine?.is_priority) return Boolean(r.is_priority) && (r.token_number ?? 0) < token;
            return Boolean(r.is_priority) || (r.token_number ?? 0) < token;
          })
          .reduce((sum, r) => sum + Math.max(1, r.patients_count ?? 1), 0);
        setAheadCount(ahead);
        setAheadEffectiveCount(effAhead);
        setHasPriorityAhead(priorityAhead);
        setInitialAhead((prev) => (prev == null || prev < ahead ? ahead : prev));
      }
    }
  };

  // Single source of truth for "people ahead": count waiting visitors with smaller token
  const fetchAhead = async () => {
    if (!myToken || isDemo) return;
    const { count } = await (supabase as any)
      .from("queue_visitors_public")
      .select("*", { count: "exact", head: true })
      .eq("queue_id", activeQueueId ?? queueId!)
      .eq("status", "waiting")
      .lt("token_number", myToken);
    setAheadCount(count ?? 0);
  };

  const handleJoin = async () => {
    unlockTurnAudio();
    setJoinError(null);
    if (!queue) return;
    const clearRememberedQueue = () => {
      const bizId = (queue as any)?.business_id;
      if (!bizId) return;
      try {
        const raw = localStorage.getItem("qblink:selectedQueueByBiz");
        if (!raw) return;
        const map = JSON.parse(raw);
        if (map && map[bizId]) {
          delete map[bizId];
          localStorage.setItem("qblink:selectedQueueByBiz", JSON.stringify(map));
        }
      } catch {}
    };
    const isRestaurant = (queue as any).queue_type === "restaurant";
    if (isRestaurant) {
      if (!partySize || partySize < 1) {
        setJoinError("Please enter your party size.");
        return;
      }
      const sizes = ((queue.table_config as any[]) || [])
        .map((t) => Number(t?.seats) || 0)
        .filter((n) => n > 0);
      const maxSeats = sizes.length ? Math.max(...sizes) : 0;
      if (maxSeats > 0 && partySize > maxSeats) {
        setJoinError(`Sorry, we don't have a table that fits ${partySize} guests. The largest table seats ${maxSeats}.`);
        return;
      }
    }
    // Logged-in customers: use their account details, no form required.
    // Guest joiners (QR scan): require name + phone.
    if (!hasCustomerProfile) {
      if (!visitorName.trim() || !phone.trim()) {
        setJoinError("Please enter both your name and phone number to get a token.");
        return;
      }
    } else if (!visitorName.trim()) {
      // Extreme fallback — should never happen since we always set a name.
      setVisitorName("Customer");
    }
    try {
      if (localStorage.getItem("qb_prefill_optout") !== "1") {
        localStorage.setItem("qb_visitor_name", visitorName.trim());
        localStorage.setItem("qb_visitor_phone", phone.trim());
      }
    } catch {}
    setJoining(true);

    const tokenNum = queue.next_token || 1;

    // Demo / non-UUID queues: simulate a successful join without hitting the DB
    if (isDemo) {
      setMyToken(tokenNum);
      setMyVisitorId(`demo-${Date.now()}`);
      setAheadCount(waitingCount);
      setInitialAhead(waitingCount);
      setJoinedAt(Date.now());
      setJoined(true);
      setJoining(false);
      hapticJoin();
      clearRememberedQueue();
      return;
    }

    if (!isDemo && queue.status === "paused") {
      const resumed = await resumePausedQueue(queue.id);
      if (resumed) {
        setQueue((prev) => (prev ? { ...prev, status: "active" } : prev));
      }
    }

    const rpcArgs: any = {
      p_queue_id: queue.id,
      p_visitor_name: (visitorName.trim() || "Customer").slice(0, 100),
      p_phone: phone.trim().slice(0, 20) || null,
    };
    let data: any = null;
    let error: any = null;
    if (isRestaurant) {
      const res = await supabase.rpc("join_restaurant_queue" as any, {
        p_parent_queue_id: queue.id,
        p_table_size: partySize,
        p_visitor_name: rpcArgs.p_visitor_name,
        p_phone: rpcArgs.p_phone,
      });
      data = res.data; error = res.error;
    } else {
      const res = await supabase.rpc("join_queue", rpcArgs);
      data = res.data; error = res.error;
    }

    if (error || !data || (Array.isArray(data) && data.length === 0)) {
      const raw = (error?.message || "").toLowerCase();
      if (raw.includes("not active") || raw.includes("paused")) {
        const resumed = await resumePausedQueue(queue.id);
        if (resumed) {
          setQueue((prev) => (prev ? { ...prev, status: "active" } : prev));
          const retry = isRestaurant
            ? await (supabase as any).rpc("join_restaurant_queue", {
                p_parent_queue_id: queue.id,
                p_table_size: partySize,
                p_visitor_name: rpcArgs.p_visitor_name,
                p_phone: rpcArgs.p_phone,
              })
            : await supabase.rpc("join_queue", rpcArgs);
          if (!retry.error && retry.data && (!Array.isArray(retry.data) || retry.data.length > 0)) {
            data = retry.data;
            error = null;
          }
        }
      }
      if (error && raw.includes("already in this queue")) {
        let existing: {
          id: string;
          queue_id: string;
          token_number: number;
          status: string;
          joined_at: string;
        } | null = null;

        const cleanPhone = phone.trim().slice(0, 20);
        if (cleanPhone) {
          const { data: rpcMatch } = await (supabase as any).rpc("find_active_queue_visitor", {
            p_queue_id: queue.id,
            p_phone: cleanPhone,
          });
          const first = Array.isArray(rpcMatch) ? rpcMatch[0] : rpcMatch;
          if (first?.id) existing = first;
        }

        if (!existing && user?.id) {
          const { data: userRows } = await (supabase as any)
            .from("queue_visitors")
            .select("id, queue_id, token_number, status, joined_at")
            .eq("customer_user_id", user.id)
            .in("status", ["waiting", "checked_in", "called", "serving"])
            .order("joined_at", { ascending: false });
          if (Array.isArray(userRows) && userRows.length > 0) {
            existing = userRows.find((r: any) => r.queue_id === queue.id) ?? null;
            if (!existing) {
              const { data: childQs } = await supabase
                .from("queues")
                .select("id")
                .eq("parent_queue_id", queue.id);
              const childSet = new Set((childQs || []).map((c: any) => c.id));
              existing = userRows.find((r: any) => childSet.has(r.queue_id)) ?? null;
            }
          }
        }

        if (!existing) {
          const saved =
            (cleanPhone ? getActiveTokenByPhone(queue.id, cleanPhone) : null) ??
            getActiveTokenForQueue(queue.id);
          if (saved) {
            const { data: pubRow } = await (supabase as any)
              .from("queue_visitors_public")
              .select("id, queue_id, token_number, status, joined_at")
              .eq("id", saved.visitorId)
              .maybeSingle();
            if (pubRow && ["waiting", "checked_in", "called", "serving"].includes(pubRow.status)) {
              existing = pubRow;
            }
          }
        }

        if (existing) {
          const targetQid = existing.queue_id || queue.id;
          const ts = existing.joined_at ? new Date(existing.joined_at).getTime() : Date.now();
          setActiveQueueId(targetQid);
          setMyToken(existing.token_number);
          setMyVisitorId(existing.id);
          setMyStatus(existing.status || "waiting");
          setJoinedAt(ts);
          setJoined(true);
          setJoinError(null);
          setJoining(false);
          saveActiveToken({
            queueId: queue.id,
            activeQueueId: targetQid,
            visitorId: existing.id,
            tokenNumber: existing.token_number,
            queueName: queue.name,
            phone: cleanPhone || undefined,
            joinedAt: ts,
          });
          toast.success(`Welcome back — you're #${existing.token_number} in line`);
          fetchLiveQueueState(existing.token_number, existing.id, targetQid);
          return;
        }
      }

      if (error || !data || (Array.isArray(data) && data.length === 0)) {
        let msg = "We couldn't add you to this queue. Please try again.";
        if (raw.includes("closed")) msg = "This queue is closed right now. Please check back later.";
        else if (raw.includes("not active") || raw.includes("paused")) msg = "This queue is paused right now. Please try again shortly.";
        else if (raw.includes("not found")) msg = "This queue link is no longer valid. Ask the business for a new one.";
        else if (raw.includes("network") || raw.includes("fetch")) msg = "Network issue. Check your connection and try again.";
        else if (raw.includes("too long")) msg = "Your name or phone number is too long. Please shorten and retry.";
        else if (raw.includes("no suitable table") || raw.includes("not available right now")) msg = `Sorry, no ${partySize}-person tables are available right now.`;
        else if (raw.includes("select a table size") || raw.includes("party size required")) msg = "Please pick your table size.";
        else if (raw.includes("already in this queue")) msg = "You're already in this queue. Open the browser where you joined or sign in to view your token.";
        else if (raw.includes("wait a moment") || raw.includes("wait before rejoining")) msg = "Please wait a moment before rejoining this queue.";
        setJoinError(msg);
        toast.error(msg);
        setJoining(false);
        return;
      }
    }

    const row = Array.isArray(data) ? data[0] : data;
    const resolvedActiveQid = isRestaurant && row.child_queue_id ? row.child_queue_id : queue.id;
    const nowTs = Date.now();
    if (queue.calm_flow_enabled && row?.id) {
      const generatedCode = row.pass_code || generateCalmFlowPassCode();
      setMyPassCode(generatedCode);
      (supabase as any)
        .from("queue_visitors")
        .update({ pass_code: generatedCode, patients_count: patientsCount })
        .eq("id", row.id)
        .then(() => {});
    } else if (row?.pass_code) {
      setMyPassCode(row.pass_code);
    }
    setMyToken(row.token_number);
    setMyVisitorId(row.id);
    // Restaurant joins land in a child queue — follow it for live updates.
    if (isRestaurant && row.child_queue_id) {
      setActiveQueueId(row.child_queue_id);
    }
    setJoined(true);
    setJoining(false);
    setJoinedAt(nowTs);
    saveActiveToken({
      queueId: queue.id,
      activeQueueId: resolvedActiveQid,
      visitorId: row.id,
      tokenNumber: row.token_number,
      queueName: queue.name,
      phone: phone.trim().slice(0, 20) || undefined,
      joinedAt: nowTs,
    });
    hapticJoin();
    clearRememberedQueue();
    // Persist the real name/phone for logged-in users so we never fall back
    // to the email prefix again.
    if (user) {
      supabase
        .from("customer_profiles")
        .upsert(
          {
            user_id: user.id,
            full_name: visitorName.trim().slice(0, 100),
            phone: phone.trim().slice(0, 20) || null,
          },
          { onConflict: "user_id" }
        )
        .then(() => {});
      // Bump favorite "last used" so this business floats to the top of My Favorites.
      const bizId = (queue as any)?.business_id;
      if (bizId) {
        (supabase as any)
          .from("customer_favorites")
          .update({ last_used_at: new Date().toISOString() })
          .eq("user_id", user.id)
          .eq("business_id", bizId)
          .then(() => {});
      }
    }
    // Fetch authoritative queue state after join
    setTimeout(() => {
      fetchLiveQueueState(
        row.token_number,
        row.id,
        isRestaurant && row.child_queue_id ? row.child_queue_id : undefined,
      );
    }, 100);
  };

  const handleLeaveQueue = async () => {
    if (!myVisitorId) return;
    if (isDemo) {
      if (queueId) clearActiveToken(queueId, myVisitorId);
      setJoined(false);
      setMyVisitorId(null);
      setMyToken(null);
      setShowLeaveConfirm(false);
      toast.success("You left the sample queue");
      return;
    }
    setLeaving(true);
    try {
      const { data: leftOk, error: rpcErr } = await (supabase as any).rpc("leave_queue", {
        p_visitor_id: myVisitorId,
      });
      if (rpcErr) {
        const { error: updErr } = await (supabase as any)
          .from("queue_visitors")
          .update({ status: "removed" })
          .eq("id", myVisitorId);
        if (updErr) throw updErr;
      } else if (leftOk === false) {
        throw new Error("Could not leave queue. Please ask staff at the counter.");
      }
      if (queueId) clearActiveToken(queueId, myVisitorId);
      setJoined(false);
      setMyVisitorId(null);
      setMyToken(null);
      setMyStatus("waiting");
      setShowLeaveConfirm(false);
      toast.success("You left the queue");
      navigate(user ? "/customer-dashboard" : "/join");
    } catch (err: any) {
      toast.error(err?.message || "Failed to leave queue");
    } finally {
      setLeaving(false);
    }
  };

  // ====== SINGLE SOURCE OF TRUTH — derived state ======
  // All user-facing numbers come from this one function. No other place computes them.
  const derived = () => {
    const serviceTime = selectedService?.estimatedDurationMinutes || queue?.estimated_service_time || 5;
    const ahead = aheadCount ?? waitingCount;
    const waitMinutes = rolling.estimatedMinutes > 0 ? rolling.estimatedMinutes : ahead * serviceTime;
    return {
      ahead,
      waitMinutes,
      liveStatus: ahead === 0 ? "You're next" : "Moving",
      confidence: rolling.confidenceScore,
      effectiveVelocity: rolling.effectiveVelocity,
    };
  };

  // Paused queues are automatically resumed once when the customer opens /join/:queueId
  // via QR scan (via the resume_paused_queue RPC); closed queues stay closed.

  if (loading) return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
    </div>
  );

  // While a QR-scan arrival is checking for an existing active token, hold the
  // spinner so the join form never flashes before the restore effect resolves.
  if (restoring) return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
      <p className="text-sm text-muted-foreground">Resuming your queue…</p>
    </div>
  );

  if (!queue) return (
    <QueueStatusEmptyState
      title="Queue not found"
      description="This queue may have been closed or the link is invalid."
    />
  );

  if (queue.status === "closed" && !joined) return (
    <QueueStatusEmptyState
      title="Queue Closed"
      description="This queue has been closed for now. Please check back later."
    />
  );

  return (
    <div
      className={
        isMobileLayout
          ? "min-h-dvh bg-background flex items-start justify-center px-3.5 pt-5 pb-24"
          : "min-h-screen bg-background flex items-center justify-center px-6 py-10"
      }
      data-layout={layoutMode}
    >
      <SEO
        title={`Join ${queue.name} — Qblink`}
        description={`Join the live queue for ${queue.name}. Track your spot and wait time from your phone.`}
        path={`/join/${queueId}`}
      />
      {celebrate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
          <div className="absolute inset-0 bg-background/85 backdrop-blur-sm animate-in fade-in duration-300" />
          <div className="relative bg-card border border-primary/25 rounded-3xl px-8 py-10 card-shadow text-center max-w-xs mx-4 animate-in zoom-in-50 duration-300">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-3">
              <BellRing className="w-7 h-7" />
            </div>
            <h2 className="text-2xl font-extrabold text-primary mb-1">It's Your Turn!</h2>
            <p className="text-sm text-muted-foreground mb-3">Please proceed to the counter</p>
            <p className="text-4xl font-extrabold text-foreground">#{myToken}</p>
          </div>
        </div>
      )}
      <div className="w-full max-w-5xl mx-auto">
        <div className="mb-5 flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => {
              if (!joined && requiredFieldsIncomplete()) {
                setShowBackConfirm(true);
              } else if (user) {
                navigate("/customer-dashboard");
              } else {
                goBack();
              }
            }}
            aria-label="Go back"
            className="min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-card border border-border shadow-sm px-3.5 py-2 text-xs font-bold text-foreground hover:bg-muted transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{user ? "Back to Dashboard" : "Back"}</span>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            {!joined && !isDemo && (queue as any).business_id && (
              <SaveBusinessButton
                businessId={(queue as any).business_id}
                businessName={queue.name}
              />
            )}
            {joined && myVisitorId && myStatus !== "served" && myStatus !== "skipped" && (
              <button
                type="button"
                onClick={() => setShowLeaveConfirm(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-danger/30 bg-danger-soft text-danger px-3.5 py-2 text-xs font-bold hover:opacity-90 transition-opacity"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Leave Queue</span>
              </button>
            )}
          </div>
        </div>

        <AlertDialog open={showLeaveConfirm} onOpenChange={setShowLeaveConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Leave this queue?</AlertDialogTitle>
              <AlertDialogDescription>
                Your token #{myToken} will be cancelled and you will lose your current spot in {queue.name}.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={leaving} onClick={() => setShowLeaveConfirm(false)}>
                Stay in queue
              </AlertDialogCancel>
              <AlertDialogAction
                disabled={leaving}
                onClick={handleLeaveQueue}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {leaving ? "Leaving..." : "Leave Queue"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={showBackConfirm} onOpenChange={setShowBackConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Leave without joining?</AlertDialogTitle>
              <AlertDialogDescription>
                Your required details are incomplete. If you go back now, you'll lose your spot in this queue and your information won't be saved.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => setShowBackConfirm(false)}>Stay and complete</AlertDialogCancel>
              <AlertDialogAction onClick={goBack}>Go back</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {joined ? (
          <div className="text-center mb-6">
            <img src={logo} alt="Qblink" className="h-10 w-10 rounded-lg object-contain mx-auto mb-3" />
            <DynamicWelcomeHeader
              name={visitorName}
              ahead={derived().ahead}
              joined={joined}
              visitCount={intel.visitCount}
              className="mb-3"
            />
            <h1 className="text-lg font-bold text-foreground">{queue.name}</h1>
            {queue.note && <p className="text-xs text-muted-foreground mt-1">{queue.note}</p>}
            {!isOnline && (
              <p className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-warning/15 text-warning text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-warning" />
                Offline — reconnecting when signal returns
              </p>
            )}
            {hasPriorityAhead && myStatus === "waiting" && !queue.calm_flow_enabled && (
              <p className="mt-2 mx-auto max-w-sm rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning font-medium">
                Attending an urgent case — your spot is safe and your estimated wait has been updated.
              </p>
            )}
            {queue.calm_flow_enabled && (
              <div className="mt-3 flex flex-col items-center gap-2.5">
                {/* 1-tap trilingual switcher */}
                <div className="inline-flex items-center rounded-full border border-border bg-card p-1 gap-1">
                  {(["en", "hi", "mr"] as CalmFlowLang[]).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setCalmLang(lang)}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                        calmLang === lang
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {CALMFLOW_TEXT[lang].langLabel}
                    </button>
                  ))}
                </div>

                {/* CalmFlow Pass Code + Phase Badge + Monotonic ETA Window */}
                {(() => {
                  const t = CALMFLOW_TEXT[calmLang];
                  const ahead = derived().ahead;
                  const eta = computeCalmFlowEtaWindow({
                    aheadEffectiveCount: aheadEffectiveCount || ahead,
                    avgServiceMins: queue.estimated_service_time || 5,
                    lowestShownMin: lowestEtaMin,
                    emergencyActive: Boolean(queue.emergency_active),
                  });
                  if (!queue.emergency_active && (lowestEtaMin === null || eta.minMins < lowestEtaMin)) {
                    setTimeout(() => setLowestEtaMin(eta.minMins), 0);
                  }
                  const phaseLabel =
                    myStatus === "called" || myStatus === "serving"
                      ? t.enterCabin
                      : ahead <= 2
                      ? t.headToClinic
                      : t.waitingCalm;
                  return (
                    <div className="w-full max-w-md rounded-2xl border border-primary/25 bg-card/80 p-3.5 text-left space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                            {t.yourPass}
                          </p>
                          <p className="text-2xl font-black font-mono text-primary">
                            {formatDisplayCode({ pass_code: myPassCode, token_number: myToken })}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                            myStatus === "called" || myStatus === "serving"
                              ? "bg-success-soft text-success"
                              : ahead <= 2
                              ? "bg-primary/15 text-primary"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {phaseLabel}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {t.estimatedWindow}: <span className="font-semibold text-foreground">{eta.label}</span>
                      </p>
                      {(queue.emergency_active || hasPriorityAhead) && myStatus === "waiting" && (
                        <p className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning font-medium">
                          {t.emergencyBanner}
                        </p>
                      )}
                      {queue.break_active && myStatus === "waiting" && (
                        <p className="rounded-xl border border-border bg-muted/60 px-3 py-2 text-xs text-foreground font-medium flex items-center gap-2">
                          <Coffee className="w-3.5 h-3.5 text-warning shrink-0" />
                          <span>{t.breakBanner}</span>
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* Left column on desktop (below join card on mobile): Business context, pulse & forecast */}
            <div className="lg:col-span-5 order-2 lg:order-1 space-y-4 min-w-0">
              <div className="bg-card rounded-2xl border border-border p-5 card-shadow">
                <div className="flex items-start gap-3.5">
                  <img src={logo} alt="Qblink" className="h-11 w-11 rounded-xl object-contain shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 className="text-xl font-bold text-foreground leading-tight">{queue.name}</h1>
                      {openState.status !== "unknown" && (
                        <span className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                          openState.status === "open"
                            ? "bg-success/10 text-success"
                            : openState.status === "holiday"
                              ? "bg-warning/10 text-warning"
                              : "bg-muted text-muted-foreground"
                        }`}>
                          {openState.status === "open" ? "● " : ""}{openState.label}
                        </span>
                      )}
                    </div>
                    {queue.note && <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{queue.note}</p>}
                    {bizAddress && (
                      <p className="text-xs text-muted-foreground mt-1.5 truncate">{bizAddress}</p>
                    )}
                  </div>
                </div>
                <DynamicWelcomeHeader
                  name={visitorName}
                  ahead={null}
                  joined={false}
                  visitCount={intel.visitCount}
                  className="mt-4 pt-4 border-t border-border/70"
                />
              </div>

              <BusinessStatusBanner
                queueId={activeQueueId ?? queueId ?? null}
                queueStatus={queue.status}
                expectedServiceMinutes={queue.estimated_service_time || 5}
                callTimes={intel.callTimes}
                waiting={intel.pulse?.waiting ?? waitingCount}
                hasData={intel.ready}
              />

              {bizFlags.show_live_queue_info && (
                <BusinessHighlightsCard
                  rating={intel.highlights?.rating}
                  totalReviews={intel.highlights?.total_reviews}
                  pulse={intel.pulse}
                  loading={!intel.ready}
                />
              )}

              {(activeQueueId || queueId) && bizFlags.show_live_queue_info && (
                <QueueForecast queueId={(activeQueueId ?? queueId)!} audience="customer" />
              )}
            </div>

            {/* Right column on desktop (first above the fold on mobile): Interactive Spotlight Join Card */}
            <div className="lg:col-span-7 order-1 lg:order-2 min-w-0">
              <SpotlightCard
                theme={theme === "dark" ? "dark" : "light"}
                spotlightColor={theme === "dark" ? "#51c2c2" : "#10637f"}
                intensity={0.14}
                borderGlow={0.35}
                className="rounded-3xl p-5 sm:p-7"
              >
                <div className="flex items-center justify-between gap-3 mb-5 pb-4 border-b border-border/60 lg:hidden">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img src={logo} alt="Qblink" className="h-9 w-9 rounded-xl object-contain shrink-0" />
                    <div className="min-w-0">
                      <p className="text-base font-bold text-foreground truncate">{queue.name}</p>
                      {openState.status !== "unknown" && (
                        <p className="text-[11px] font-medium text-muted-foreground">{openState.label}</p>
                      )}
                    </div>
                  </div>
                </div>

                {bizFlags.show_live_queue_info ? (
                  <div className="grid grid-cols-2 gap-3 mb-6">
                    <div className="rounded-2xl border border-border/70 bg-background/70 p-4 text-center">
                      <div className="flex items-center justify-center gap-1.5 text-muted-foreground text-xs font-medium mb-1.5">
                        <Users className="w-3.5 h-3.5 text-primary" /> In queue
                      </div>
                      <div className="flex justify-center text-foreground">
                        <Counter value={waitingCount} fontSize={28} fontWeight={700} tabular />
                      </div>
                    </div>
                    <div className="rounded-2xl border border-border/70 bg-background/70 p-4 text-center">
                      <div className="flex items-center justify-center gap-1.5 text-muted-foreground text-xs font-medium mb-1.5">
                        <Clock className="w-3.5 h-3.5 text-primary" /> Est. wait
                      </div>
                      <div className="flex justify-center text-foreground">
                        <Counter
                          value={waitingCount * (queue.estimated_service_time || 5)}
                          suffix="m"
                          fontSize={28}
                          fontWeight={700}
                          tabular
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-muted/40 p-3 mb-6 text-center text-xs text-muted-foreground">
                    Queue status available upon arrival.
                  </div>
                )}

                {openState.status === "closed" || openState.status === "holiday" ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-center">
                      <p className="text-sm font-semibold text-warning">
                        {openState.status === "holiday" ? "Closed for holiday" : "Currently closed"}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">{openState.detail}</p>
                    </div>
                    <a
                      href={bizAddress ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(bizAddress)}` : "#"}
                      target={bizAddress ? "_blank" : undefined}
                      rel="noreferrer"
                      onClick={(e) => { if (!bizAddress) e.preventDefault(); }}
                      className="w-full min-h-[44px] inline-flex items-center justify-center bg-card border border-primary/40 text-primary py-3 rounded-xl text-sm font-semibold hover:bg-primary/5 transition-colors"
                    >
                      Visit Business
                    </a>
                    <p className="text-xs text-muted-foreground text-center">
                      You can join the queue once this business reopens.
                    </p>
                  </div>
                ) : !bizFlags.remote_joining_enabled ? (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-border bg-muted/40 p-3 text-center text-sm text-muted-foreground">
                      Remote joining is currently unavailable.
                    </div>
                    <a
                      href={bizAddress ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(bizAddress)}` : "#"}
                      target={bizAddress ? "_blank" : undefined}
                      rel="noreferrer"
                      onClick={(e) => { if (!bizAddress) e.preventDefault(); }}
                      className="w-full min-h-[44px] inline-flex items-center justify-center bg-card border border-primary/40 text-primary py-3 rounded-xl text-sm font-semibold hover:bg-primary/5 transition-colors"
                    >
                      Visit Business
                    </a>
                    <p className="text-xs text-muted-foreground text-center">
                      Please visit in person to join the queue.
                    </p>
                  </div>
                ) : hasCustomerProfile ? (
                  <>
                    <div className="bg-primary/5 border border-primary/15 rounded-xl p-3.5 mb-5 flex items-center gap-2.5">
                      <UserCircle2 className="w-5 h-5 text-primary shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground">Joining as</p>
                        <p className="text-sm font-semibold text-foreground truncate">{visitorName}</p>
                      </div>
                    </div>
                    {joinError && (
                      <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 mb-4 flex gap-2.5">
                        <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                        <p className="text-sm text-destructive font-medium leading-snug">{joinError}</p>
                      </div>
                    )}
                    {(queue as any).queue_type === "restaurant" && (
                      <PartySizeField
                        value={partySize}
                        onChange={setPartySize}
                        options={deriveJoinPartySizes(queue)}
                        locked={sizeLocked}
                      />
                    )}
                    {queue.calm_flow_enabled && (queue as any).queue_type !== "restaurant" && (
                      <div className="mb-4">
                        <p className="text-xs font-semibold text-muted-foreground mb-2">
                          Patients with you today
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          {([1, 2, 3] as const).map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setPatientsCount(n)}
                              className={`min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
                                patientsCount === n
                                  ? "bg-primary text-primary-foreground border-primary"
                                  : "bg-background border-border text-foreground hover:bg-muted"
                              }`}
                            >
                              {n === 1 ? "1 patient" : `${n} patients`}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <SpecularButton
                      type="button"
                      onClick={handleJoin}
                      disabled={joining || !profileLoaded}
                      size="md"
                      tint="#10637f"
                      tintOpacity={1}
                      textColor="#ffffff"
                      lineColor="#51c2c2"
                      className="w-full min-h-[48px] font-semibold"
                    >
                      {joining ? "Joining..." : "Join Queue"}
                    </SpecularButton>
                  </>
                ) : (
                  <>
                    {user && profileLoaded && (
                      <div className="rounded-xl border border-warning/50 bg-warning-soft p-3 mb-4 flex gap-2.5">
                        <AlertCircle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-warning font-semibold leading-snug">No customer profile found on your account.</p>
                          <p className="text-xs text-warning/80 leading-snug mt-0.5">Enter your details below — we'll save them for next time.</p>
                        </div>
                      </div>
                    )}
                    <div className="bg-muted/40 border border-border/80 rounded-xl p-3.5 mb-5">
                      <p className="text-xs font-semibold text-foreground tracking-wide mb-1.5">How it works</p>
                      <ol className="text-xs text-foreground/80 space-y-1 list-decimal list-inside">
                        <li>Enter your name and phone to get a token.</li>
                        <li>Track your live position — no need to stay in line.</li>
                        <li>You'll be alerted when it's your turn.</li>
                      </ol>
                    </div>
                    <div className="space-y-3 mb-4">
                      <PrefillNotice
                        visible={prefilled}
                        onClear={() => { setVisitorName(""); setPhone(""); setPrefilled(false); }}
                        onUpdate={(n, p) => { setVisitorName(n); setPhone(p); setPrefilled(true); }}
                      />
                      <input type="text" required autoComplete="name" placeholder="Your name *" value={visitorName} onChange={e => setVisitorName(e.target.value)} className="w-full min-h-[44px] px-4 py-3 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors" />
                      <input type="tel" inputMode="tel" autoComplete="tel" required placeholder="Phone *" value={phone} onChange={e => setPhone(e.target.value)} className="w-full min-h-[44px] px-4 py-3 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors" />
                    </div>
                    {joinError && (
                      <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 mb-3 flex gap-2.5">
                        <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                        <p className="text-sm text-destructive font-medium leading-snug">{joinError}</p>
                      </div>
                    )}
                    <p className="text-xs text-muted-foreground text-center mb-4">
                      Have an account?{" "}
                      <Link to={`/auth/signin?next=/join/${queueId}`} className="text-primary font-semibold hover:underline">Sign in</Link> to skip this.
                      <br />
                      New here?{" "}
                      <Link to={`/auth/customer?next=/join/${queueId}`} className="text-primary font-semibold hover:underline">Create account</Link>
                    </p>
                    {(queue as any).queue_type === "restaurant" && (
                      <PartySizeField
                        value={partySize}
                        onChange={setPartySize}
                        options={deriveJoinPartySizes(queue)}
                        locked={sizeLocked}
                      />
                    )}
                    {queue.calm_flow_enabled && (queue as any).queue_type !== "restaurant" && (
                      <div className="mb-4">
                        <p className="text-xs font-semibold text-muted-foreground mb-2">
                          Patients with you today
                        </p>
                        <div className="grid grid-cols-3 gap-2">
                          {([1, 2, 3] as const).map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setPatientsCount(n)}
                              className={`min-h-[40px] rounded-xl border text-xs font-semibold transition-colors ${
                                patientsCount === n
                                  ? "bg-primary text-primary-foreground border-primary"
                                  : "bg-background border-border text-foreground hover:bg-muted"
                              }`}
                            >
                              {n === 1 ? "1 patient" : `${n} patients`}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <SpecularButton
                      type="button"
                      onClick={handleJoin}
                      disabled={joining}
                      size="md"
                      tint="#10637f"
                      tintOpacity={1}
                      textColor="#ffffff"
                      lineColor="#51c2c2"
                      className="w-full min-h-[48px] font-semibold"
                    >
                      {joining ? (
                        "Joining..."
                      ) : prefilled && visitorName && phone ? (
                        <span className="inline-flex items-center justify-center gap-1.5">
                          <Zap className="w-4 h-4 text-primary-foreground" />
                          <span>One-Tap Quick Join</span>
                        </span>
                      ) : (
                        "Join Queue"
                      )}
                    </SpecularButton>
                  </>
                )}
              </SpotlightCard>
            </div>
          </div>
        )}

        {joined && (
          <div className="space-y-5">
            <SuccessCelebration token={myToken} visible={showJoinSuccess} />
            {myStatus === "called" || myStatus === "served" || myStatus === "skipped" ? (
              <div className="bg-card rounded-2xl p-6 sm:p-8 card-shadow text-center max-w-lg mx-auto">
                {myStatus === "called" ? (
                  <>
                    <div className="w-20 h-20 rounded-full bg-success-soft flex items-center justify-center mx-auto mb-4">
                      <CheckCircle className="w-10 h-10 text-success" />
                    </div>
                    <h2 className="text-2xl font-bold text-success mb-2">It's Your Turn!</h2>
                    <p className="text-5xl font-extrabold text-foreground mb-2">
                      {formatDisplayCode({ pass_code: myPassCode, token_number: myToken })}
                    </p>
                    <p className="text-sm text-muted-foreground">Please proceed to the counter.</p>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!myVisitorId) return;
                        const { error } = await (supabase as any).rpc("check_in_visitor", { p_visitor_id: myVisitorId });
                        if (error) return toast.error(error.message || "Check-in failed");
                        toast.success("Checked in — the counter has been notified");
                      }}
                      className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90"
                      aria-label="Confirm arrival and check in"
                    >
                      <CheckCircle className="w-4 h-4" /> I've arrived — Check in
                    </button>
                    <p className="text-xs text-muted-foreground mt-2">
                      Please check in soon to avoid being marked as a no-show.
                    </p>
                  </>
                ) : myStatus === "served" ? (
                  <>
                    <div className="w-16 h-16 rounded-full bg-success-soft flex items-center justify-center mx-auto mb-4">
                      <CheckCircle className="w-8 h-8 text-success" />
                    </div>
                    <h2 className="text-xl font-bold text-foreground mb-2">You've Been Served</h2>
                    <p className="text-sm text-muted-foreground">Thank you for visiting!</p>
                  </>
                ) : (
                  <>
                    <h2 className="text-xl font-bold text-warning mb-2">Skipped</h2>
                    <p className="text-sm text-muted-foreground">You were skipped. Please check with the counter.</p>
                  </>
                )}
              </div>
            ) : (
              (() => {
                const d = derived();
                return (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                      <div className="lg:col-span-7 space-y-5 min-w-0 lg:sticky lg:top-6">
                        <LiveWaitingExperience
                          ahead={d.ahead}
                          waitMinutes={d.waitMinutes}
                          liveStatus={d.liveStatus}
                          myToken={myToken}
                          nowServing={nowServingToken}
                          serviceTime={queue.estimated_service_time || 5}
                          onRefresh={refreshNow}
                          initialAhead={initialAhead ?? undefined}
                          joinedAt={joinedAt ?? undefined}
                          graceStatus={graceStatus}
                          graceExpiresAt={graceExpiresAt}
                          onRequestGrace={handleRequestGrace}
                          velocityConfidence={d.confidence}
                          effectiveVelocity={d.effectiveVelocity}
                        />
                      </div>

                      <div className="lg:col-span-5 space-y-4 min-w-0">
                        <QueueTimeline
                          tokens={intel.tokens}
                          myToken={myToken}
                          nowServing={nowServingToken}
                          loading={!intel.ready}
                        />
                        <LiveActivityFeed events={intel.activity} loading={!intel.ready} />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
                      <TrustPrivacyCard />
                      <FounderContact />
                    </div>

                    <div className="hidden sm:block">
                      <AIAssistant
                        mode="queue_companion"
                        queueContext={{
                          user_position: d.ahead,
                          estimated_wait_time: d.waitMinutes,
                          now_serving: nowServingToken,
                          user_token: myToken,
                          business_name: queue.name,
                        }}
                      />
                    </div>
                  </div>
                );
              })()
            )}
          </div>
        )}

        <p className="text-center text-xs text-muted-foreground mt-6">
          Powered by <a href="/" className="text-primary hover:underline">Qblink</a>
        </p>
      </div>
    </div>
  );
};

export default JoinQueue;

const DEFAULT_PARTY_SIZES = [1, 2, 3, 4, 5, 6, 8, 10];
const FLEXIBLE_PARTY_SIZES = [1, 2, 3, 4, 5, 6, 7];

// What party sizes should the customer see when joining a restaurant?
//  - Flexible (default): every-day party sizes (1..7+). The system auto-routes
//    them to the smallest available table that fits.
//  - Strict: only sizes the restaurant explicitly seats.
const deriveJoinPartySizes = (queue: any): number[] => {
  const policy = (queue?.seating_policy as string) || "flexible";
  const tables = (queue?.table_config as Array<{ seats: number; count: number }> | null) || [];
  const fromTables = Array.from(
    new Set(
      tables
        .filter((t) => (t?.count ?? 0) > 0 && (t?.seats ?? 0) > 0)
        .map((t) => Number(t.seats)),
    ),
  ).sort((a, b) => a - b);
  if (policy === "strict") {
    if (fromTables.length) return fromTables;
    const configured = (queue?.party_sizes as number[] | null) || [];
    return configured.length ? configured : DEFAULT_PARTY_SIZES;
  }
  // Flexible mode: show simple everyday party sizes regardless of internal seats.
  return FLEXIBLE_PARTY_SIZES;
};

const PartySizeField = ({
  value,
  onChange,
  options,
  locked,
}: {
  value: number;
  onChange: (n: number) => void;
  options?: number[] | null;
  locked?: boolean;
}) => {
  const sizes = (options && options.length ? options : DEFAULT_PARTY_SIZES)
    .slice()
    .sort((a, b) => a - b);
  // Ensure current value is one of the configured chips; default to smallest.
  useEffect(() => {
    if (locked) return;
    if (!sizes.includes(value)) onChange(sizes[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sizes.join(","), locked]);

  if (locked) {
    return (
      <div className="mb-4 rounded-xl border border-primary/30 bg-primary/5 p-3">
        <p className="text-xs font-semibold text-primary uppercase tracking-wider">Party size</p>
        <p className="text-sm font-semibold text-foreground mt-0.5">
          Joining for {value} {value === 1 ? "person" : "people"}
        </p>
        <p className="text-xs text-muted-foreground mt-1 leading-snug">
          We'll seat you at the best-fit table.
        </p>
      </div>
    );
  }

  return (
    <div className="mb-4">
      <label className="text-sm font-semibold text-foreground mb-2 block">
        How many people are joining today? <span className="text-destructive">*</span>
      </label>
      <p className="text-xs text-muted-foreground mb-2">
        Just tell us your party size — we'll match you with the right table.
      </p>
      <div
        role="radiogroup"
        aria-label="Party size"
        className="flex flex-wrap gap-2"
      >
        {sizes.map((n) => {
          const active = value === n;
          const isMax = sizes.length > 0 && n === Math.max(...sizes);
          return (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(n)}
              className={`min-w-[52px] px-4 py-3 rounded-xl text-base font-semibold border transition-colors ${
                active
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-background text-foreground/80 hover:text-foreground hover:border-primary/40"
              }`}
            >
              {isMax && n >= 7 ? `${n}+` : n}
            </button>
          );
        })}
      </div>
    </div>
  );
};
