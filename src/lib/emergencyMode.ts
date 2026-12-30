/**
 * Shared eligibility helpers and exact copy keys for QBlink Emergency Mode.
 * Enabled for all businesses so any queue operator can broadcast a delay
 * notice beside Pause Queue.
 */

export const EMERGENCY_COPY = {
  label: "Emergency Mode active",
  waitingBody: "Wait times may change due to an emergency. Your token is still valid.",
  preJoinBody: "Wait times may change due to an emergency.",
  calledBody: "Emergency Mode is active for this queue.",
  estimateFallback: "Wait time may vary",
  hospitalUrgentBanner: "Need urgent help? Tell hospital staff immediately. Do not wait for a token.",
  reconnectingMessage: "Reconnecting. Check with staff for current wait times.",
  staffStartTitle: (queueName: string) => `Start Emergency Mode for ${queueName}?`,
  staffStartBody: "Customers in this queue will see a delay notice. Calls will continue unless you pause the queue.",
  staffStartConfirm: "Start Emergency Mode",
  staffEndTitle: (queueName: string) => `End Emergency Mode for ${queueName}?`,
  staffEndBody: "The emergency notice will disappear. Paused calls will stay paused. Any patient priorities will remain in place.",
  staffEndConfirm: "End Emergency Mode",
  staffActiveRunning: "Delay notice active. Calls can continue.",
  staffActivePaused: "Delay notice active. Calls are paused.",
  staffErrorChecking: "Couldn’t confirm Emergency Mode. Checking queue status…",
  startAction: "Emergency Mode",
  endAction: "End Emergency Mode",
  prioritiseAction: "Prioritise patient",
  removePriorityAction: "Remove priority",
  priorityBadge: "Priority",
} as const;

export function isMedicalCategory(category?: string | null): boolean {
  if (typeof category !== "string") return false;
  const norm = category.trim().toLowerCase();
  return norm === "clinic" || norm === "hospital";
}

export function isHospitalCategory(category?: string | null): boolean {
  if (typeof category !== "string") return false;
  return category.trim().toLowerCase() === "hospital";
}

/**
 * Emergency Mode is enabled for all Clinics and Hospitals.
 */
export function isEmergencyEligible(
  category?: string | null,
  _orgTypeConfirmed?: boolean | null,
): boolean {
  return isMedicalCategory(category);
}

/**
 * Authoritative waiting-row comparator matching Postgres:
 *   priority first, then original arrival time, then stable unique ID.
 */
export function sortMedicalWaitingRows<
  T extends { is_priority?: boolean | null; joined_at: string; id: string }
>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    const ap = a.is_priority ? 1 : 0;
    const bp = b.is_priority ? 1 : 0;
    if (bp !== ap) return bp - ap;
    const at = new Date(a.joined_at).getTime();
    const bt = new Date(b.joined_at).getTime();
    if (at !== bt) return at - bt;
    return a.id.localeCompare(b.id);
  });
}

export function formatEmergencyStartTime(iso?: string | null): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}
