const ALERTS_STORAGE_KEY = "qblink:turn_alerts_enabled";

let sharedCtx: AudioContext | null = null;
let listenersAttached = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    sharedCtx = new Ctx();
  }
  return sharedCtx;
}

export function isTurnSoundEnabled(): boolean {
  if (typeof localStorage === "undefined") return true;
  try {
    return localStorage.getItem(ALERTS_STORAGE_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setTurnSoundEnabled(enabled: boolean): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(ALERTS_STORAGE_KEY, enabled ? "1" : "0");
  } catch { /* ignore */ }
}

/**
 * Unlocks the shared AudioContext during a user gesture so async turn-ready
 * chimes can play reliably on mobile Safari/Chrome and desktop browsers.
 */
export function unlockTurnAudio(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.01);
  } catch { /* audio unavailable */ }
}

/**
 * Registers one-time global gesture listeners to unlock Web Audio early.
 */
export function attachTurnAudioUnlockListeners(): void {
  if (typeof window === "undefined" || listenersAttached) return;
  listenersAttached = true;
  const onGesture = () => {
    unlockTurnAudio();
  };
  window.addEventListener("pointerdown", onGesture, { passive: true, capture: true });
  window.addEventListener("keydown", onGesture, { passive: true, capture: true });
}

function scheduleTone(ctx: AudioContext, freq: number, offsetSec: number, durationSec: number, peak = 0.35): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  const t0 = ctx.currentTime + offsetSec;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.02);
  gain.gain.linearRampToValueAtTime(0, t0 + durationSec);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durationSec + 0.02);
}

/**
 * Plays a clear multi-note chime when the customer's turn is ready.
 */
export async function playTurnReadyChime(): Promise<boolean> {
  if (!isTurnSoundEnabled()) return false;
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => {});
    }
    // 3-note ascending chime, repeated gently once
    scheduleTone(ctx, 880, 0, 0.18, 0.38);
    scheduleTone(ctx, 1175, 0.2, 0.18, 0.38);
    scheduleTone(ctx, 1568, 0.4, 0.28, 0.42);
    scheduleTone(ctx, 880, 0.85, 0.16, 0.3);
    scheduleTone(ctx, 1175, 1.03, 0.16, 0.3);
    scheduleTone(ctx, 1568, 1.21, 0.26, 0.35);
    return true;
  } catch {
    return false;
  }
}

/**
 * Subtle single ping when enabling Turn Alerts.
 */
export async function playTurnConfirmPing(): Promise<boolean> {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      await ctx.resume().catch(() => {});
    }
    scheduleTone(ctx, 1046.5, 0, 0.14, 0.2);
    return true;
  } catch {
    return false;
  }
}
