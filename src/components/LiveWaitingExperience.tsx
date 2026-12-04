import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Clock,
  RefreshCw,
  Users,
  Wifi,
  BellRing,
  Timer,
  Hourglass,
  Zap,
  Share2,
  Footprints,
} from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { WebPushProvider, NotificationPermissionState } from "@/lib/notifications/providers/webPushProvider";
import { formatGraceCountdown, getRemainingGraceSeconds, GraceStatus } from "@/lib/arrivalGraceEngine";
import { toast } from "sonner";
import { hapticSuccess } from "@/lib/haptics";
import BellToggle from "@/components/reactbits/BellToggle";
import {
  isTurnSoundEnabled,
  playTurnConfirmPing,
  setTurnSoundEnabled,
  unlockTurnAudio,
} from "@/lib/turnSound";

interface Props {
  ahead: number;
  waitMinutes: number;
  liveStatus: string;
  myToken: number | null;
  nowServing: number | null;
  serviceTime: number;
  onRefresh: () => void;
  initialAhead?: number;
  joinedAt?: number;
  graceStatus?: GraceStatus;
  graceExpiresAt?: number | null;
  onRequestGrace?: () => void;
  velocityConfidence?: number;
  effectiveVelocity?: number;
}

/**
 * Minimal Bento Grid Live Queue Pass for both mobile (2-col) and desktop (6-col).
 */
const LiveWaitingExperience = ({
  ahead,
  waitMinutes,
  liveStatus,
  myToken,
  nowServing,
  onRefresh,
  initialAhead,
  joinedAt,
  graceStatus = "none",
  graceExpiresAt,
  onRequestGrace,
  velocityConfidence,
}: Props) => {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshBtnRef = useRef<HTMLButtonElement | null>(null);
  const [pushState, setPushState] = useState<NotificationPermissionState>(() => WebPushProvider.getPermission());
  const [soundAlertsOn, setSoundAlertsOn] = useState<boolean>(() => isTurnSoundEnabled());
  const [graceRemaining, setGraceRemaining] = useState<number>(0);

  useEffect(() => {
    if (graceExpiresAt) {
      const update = () => setGraceRemaining(getRemainingGraceSeconds(graceExpiresAt));
      update();
      const interval = setInterval(update, 1000);
      return () => clearInterval(interval);
    }
  }, [graceExpiresAt]);

  const alertsActive = pushState === "granted" || soundAlertsOn;

  const handleToggleAlerts = async (enable: boolean) => {
    if (!enable) {
      setTurnSoundEnabled(false);
      setSoundAlertsOn(false);
      toast.info("Turn sound alerts paused");
      return;
    }

    unlockTurnAudio();
    setTurnSoundEnabled(true);
    setSoundAlertsOn(true);
    void playTurnConfirmPing();
    hapticSuccess();

    if (WebPushProvider.isSupported() && pushState === "default") {
      const res = await WebPushProvider.requestPermission();
      setPushState(res);
      if (res === "granted") {
        toast.success("Turn sound & push alerts enabled!");
        return;
      }
      if (res === "denied") {
        toast.success("Turn sound & vibration alerts enabled!", {
          description: "Browser notifications are blocked in settings — keep this tab open for audio alerts.",
        });
        return;
      }
    }

    toast.success("Turn sound & alerts active!", {
      description: pushState === "granted"
        ? "Sound & browser notifications are ready for your turn."
        : "You'll hear a chime and vibration as soon as your turn is ready.",
    });
  };

  const handleSharePass = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `My Qblink Queue Pass #${myToken}`,
          text: `Tracking my live queue position (#${myToken}) on Qblink. Estimated wait: ${waitMinutes} mins.`,
          url: window.location.href,
        });
        hapticSuccess();
      } catch {
        // User cancelled share dialog
      }
    } else if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(window.location.href).then(() => {
        hapticSuccess();
        toast.success("Pass link copied!");
      }).catch(() => {
        toast.info("Copy your link from the browser address bar to save this pass.");
      });
    } else {
      toast.info("Copy your link from the browser address bar to save this pass.");
    }
  };

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await Promise.resolve(onRefresh());
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  const handleRefreshRef = useRef(handleRefresh);
  handleRefreshRef.current = handleRefresh;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        refreshBtnRef.current?.focus();
        handleRefreshRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const baseline = Math.max(initialAhead ?? ahead, ahead, 1);
  const moved = Math.max(baseline - ahead, 0);
  const progressPct = Math.min(100, Math.round((moved / baseline) * 100));

  const [nowTs, setNowTs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowTs(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const minutesSaved = joinedAt ? Math.max(0, Math.floor((nowTs - joinedAt) / 60_000)) : 0;

  const prevAheadRef = useRef<number>(ahead);
  useEffect(() => {
    const prev = prevAheadRef.current;
    if (ahead < prev) {
      try {
        const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
        if (Ctx) {
          const ctx = new Ctx();
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.type = "sine";
          o.frequency.value = 880;
          g.gain.setValueAtTime(0, ctx.currentTime);
          g.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.02);
          g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.18);
          o.connect(g).connect(ctx.destination);
          o.start();
          o.stop(ctx.currentTime + 0.2);
          setTimeout(() => ctx.close?.().catch(() => {}), 400);
        }
      } catch { /* audio unavailable */ }
      if ("vibrate" in navigator) {
        try {
          (navigator as any).vibrate?.(20);
        } catch { /* ignore */ }
      }
    }
    prevAheadRef.current = ahead;
  }, [ahead]);

  const currentStep = ahead === 0 ? 3 : ahead <= 2 ? 2 : 1;
  const showGrace = ahead === 0 || liveStatus.includes("next") || currentStep >= 2;

  return (
    <section className="w-full text-left" aria-label="Live queue status">
      {/* Minimal Top Status Bar */}
      <div className="flex items-center justify-between gap-2 mb-3 px-1">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-[11px] font-mono font-bold tracking-wider uppercase">
          <span className="w-1.5 h-1.5 rounded-full bg-success" />
          Live Pass
        </span>

        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground font-mono mr-1">
            <Wifi className="w-3 h-3 text-success" />
            Synced
          </span>
          <button
            type="button"
            onClick={handleSharePass}
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl border border-border/70 bg-card text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
            aria-label="Share queue pass"
            title="Share pass"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
          <button
            ref={refreshBtnRef}
            type="button"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl border border-border/70 bg-card text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors disabled:opacity-50"
            aria-label="Refresh live status"
            title="Refresh (R)"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-primary" : ""}`} />
          </button>
        </div>
      </div>

      {/* Bento Grid: 2-col on mobile, 6-col on desktop */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {/* Bento 1: Hero Token + Now Serving */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="col-span-2 md:col-span-4 rounded-3xl border border-border/80 bg-card p-5 sm:p-6 card-shadow flex flex-col justify-between gap-4"
        >
          <div className="flex items-center gap-5 sm:gap-6">
            <div
              className="relative h-24 w-24 sm:h-28 sm:w-28 shrink-0"
              role="progressbar"
              aria-label={`Queue progress for token ${myToken ?? ""}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progressPct}
            >
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true" focusable="false">
                <circle cx="60" cy="60" r="50" stroke="hsl(var(--muted))" strokeWidth="8" fill="none" opacity="0.7" />
                <motion.circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="hsl(var(--primary))"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 50}
                  initial={{ strokeDashoffset: 2 * Math.PI * 50 }}
                  animate={{ strokeDashoffset: 2 * Math.PI * 50 * (1 - progressPct / 100) }}
                  transition={{ duration: 1, ease: "easeOut" }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[9px] uppercase font-mono tracking-wider text-muted-foreground">
                  Token
                </span>
                <span className="text-xl sm:text-2xl font-extrabold text-foreground leading-none tracking-tight tabular-nums">
                  #{myToken}
                </span>
                <span className="text-[10px] text-primary font-bold mt-1">
                  <AnimatedNumber value={progressPct} suffix="%" ariaLive={false} />
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">
                Now Serving
              </p>
              <p className="text-2xl sm:text-3xl font-extrabold text-foreground leading-tight mt-0.5 tabular-nums">
                {typeof nowServing === "number" ? (
                  <AnimatedNumber value={nowServing} prefix="#" invertHighlight ariaLive={false} />
                ) : (
                  <span>—</span>
                )}
              </p>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                <Activity className="w-3.5 h-3.5" />
                <span>{liveStatus}</span>
              </div>
            </div>
          </div>

          {/* Minimal 3-segment journey bar */}
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            {[
              { step: 1, label: "Joined" },
              { step: 2, label: "Get Ready" },
              { step: 3, label: "Your Turn" },
            ].map((item) => {
              const active = currentStep >= item.step;
              return (
                <div key={item.step} className="space-y-1">
                  <div
                    className={`h-1.5 rounded-full transition-colors duration-500 ${
                      active
                        ? item.step === 3
                          ? "bg-success"
                          : "bg-primary"
                        : "bg-muted"
                    }`}
                  />
                  <p className={`text-[10px] font-medium ${active ? "text-foreground" : "text-muted-foreground"}`}>
                    {item.label}
                  </p>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Bento 2 & 3: Ahead of You + Est. Wait (side-by-side on mobile, stacked right column on desktop) */}
        <dl className="col-span-2 md:col-span-2 grid grid-cols-2 md:grid-cols-1 gap-3">
          <div className="rounded-3xl border border-border/80 bg-card p-4 sm:p-5 card-shadow flex flex-col justify-between">
            <dt className="flex items-center gap-1.5 text-[10px] uppercase font-mono tracking-wider text-muted-foreground whitespace-nowrap">
              <Users className="w-3.5 h-3.5 text-primary shrink-0" />
              <span>Ahead of you</span>
            </dt>
            <dd className="text-2xl sm:text-3xl font-black text-foreground mt-2 tabular-nums">
              <AnimatedNumber value={ahead} ariaLive={false} />
            </dd>
          </div>

          <div className="rounded-3xl border border-border/80 bg-card p-4 sm:p-5 card-shadow flex flex-col justify-between">
            <dt className="flex items-center justify-between gap-1 text-[10px] uppercase font-mono tracking-wider text-muted-foreground whitespace-nowrap">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>Est. wait</span>
              </span>
              {velocityConfidence && velocityConfidence >= 70 && (
                <span className="text-[9px] text-success font-semibold inline-flex items-center gap-0.5">
                  <Zap className="w-2.5 h-2.5" /> Live
                </span>
              )}
            </dt>
            <dd className="text-2xl sm:text-3xl font-black text-foreground mt-2 tabular-nums">
              <AnimatedNumber value={waitMinutes} suffix=" min" ariaLive={false} />
            </dd>
          </div>
        </dl>

        {/* Bento 4 (conditional): Arrival Grace CTA */}
        {showGrace && (
          <div className="col-span-2 md:col-span-6 rounded-3xl border border-primary/25 bg-primary/5 p-4 sm:p-5">
            {graceStatus === "active" || graceStatus === "requested" ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-warning-soft text-warning flex items-center justify-center shrink-0">
                    <Hourglass className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs sm:text-sm font-bold text-foreground">Arrival Grace Active</h4>
                    <p className="text-[11px] text-muted-foreground">
                      Staff knows you're on your way — head to the counter.
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono text-base font-black text-warning block tabular-nums">
                    {formatGraceCountdown(graceRemaining)}
                  </span>
                  <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold">Left</span>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-foreground flex items-center gap-1.5">
                    <Footprints className="w-4 h-4 text-primary shrink-0" />
                    <span>{ahead === 0 ? "You're called right now!" : "Your turn is approaching"}</span>
                  </h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Give staff a 2-minute arrival heads-up if you're walking over.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRequestGrace}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-all shrink-0 inline-flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <Footprints className="w-3.5 h-3.5" />
                  <span>I'm 2 mins away</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Bento 5: Turn Alerts */}
        <div className="col-span-2 md:col-span-3 rounded-3xl border border-border/80 bg-card p-4 sm:p-5 card-shadow flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-foreground">Turn Alerts</p>
              <p className="text-[11px] text-muted-foreground truncate">
                {alertsActive ? "Sound & turn alerts active" : "Tap to enable sound & alerts"}
              </p>
            </div>
          </div>
          <BellToggle
            offLabel="Notify me"
            onLabel="Active"
            color="#f4f2eb"
            background="#0e1e34"
            onColor="#0e1e34"
            onBackground="#51c2c2"
            size="sm"
            radius={22}
            ringAmplitude={17}
            ringPasses={5}
            ringDecay={1}
            ringDuration={820}
            ringPivot={16}
            crossfadeMs={200}
            revealBounce={0}
            count={ahead <= 2 ? 1 : 0}
            badge
            badgeColor="#c93a3a"
            waves
            clapper={false}
            pressed={alertsActive}
            onChange={(next) => {
              void handleToggleAlerts(next);
            }}
          />
        </div>

        {/* Bento 6: Time Saved */}
        <div className="col-span-2 md:col-span-3 rounded-3xl border border-border/80 bg-card p-4 sm:p-5 card-shadow flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Timer className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground">
              Time saved
            </p>
            <p className="text-sm font-bold text-foreground leading-tight mt-0.5">
              <span className="text-primary font-black tabular-nums">
                <AnimatedNumber value={minutesSaved} suffix=" min" />
              </span>{" "}
              off your feet
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default LiveWaitingExperience;
