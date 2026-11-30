export interface StoredActiveToken {
  queueId: string;
  activeQueueId?: string;
  visitorId: string;
  tokenNumber: number;
  queueName: string;
  phone?: string;
  joinedAt: number;
}

const STORAGE_KEY = "qblink:active_tokens_v1";
const MAX_AGE_MS = 12 * 60 * 60 * 1000;
export const ACTIVE_TOKEN_EVENT = "qblink:active-token-changed";

function notifyChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ACTIVE_TOKEN_EVENT));
  }
}

export function readActiveTokens(nowMs: number = Date.now()): StoredActiveToken[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (item): item is StoredActiveToken =>
        Boolean(item) &&
        typeof item.queueId === "string" &&
        typeof item.visitorId === "string" &&
        typeof item.tokenNumber === "number" &&
        typeof item.queueName === "string" &&
        typeof item.joinedAt === "number" &&
        nowMs - item.joinedAt <= MAX_AGE_MS
    );
    if (valid.length !== parsed.length) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(valid));
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveActiveToken(entry: StoredActiveToken): void {
  if (typeof localStorage === "undefined") return;
  try {
    const existing = readActiveTokens().filter(
      (t) => t.queueId !== entry.queueId && t.visitorId !== entry.visitorId
    );
    const next = [entry, ...existing].slice(0, 5);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    notifyChanged();
  } catch {
    // ignore storage errors
  }
}

export function getActiveTokenForQueue(queueId: string): StoredActiveToken | null {
  return readActiveTokens().find((t) => t.queueId === queueId || t.activeQueueId === queueId) ?? null;
}

export function getActiveTokenByPhone(queueId: string, phone: string): StoredActiveToken | null {
  const clean = phone.trim();
  if (!clean) return null;
  return (
    readActiveTokens().find(
      (t) => (t.queueId === queueId || t.activeQueueId === queueId) && t.phone === clean
    ) ?? null
  );
}

export function getLatestActiveToken(): StoredActiveToken | null {
  const list = readActiveTokens();
  if (list.length === 0) return null;
  return [...list].sort((a, b) => b.joinedAt - a.joinedAt)[0] ?? null;
}

export function clearActiveToken(queueId: string, visitorId?: string): void {
  if (typeof localStorage === "undefined") return;
  try {
    const existing = readActiveTokens();
    const next = existing.filter(
      (t) =>
        t.queueId !== queueId &&
        t.activeQueueId !== queueId &&
        (!visitorId || t.visitorId !== visitorId)
    );
    if (next.length !== existing.length) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      notifyChanged();
    }
  } catch {
    // ignore storage errors
  }
}
