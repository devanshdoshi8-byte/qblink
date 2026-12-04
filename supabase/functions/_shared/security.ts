export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
};

export interface RateLimitConfig {
  /** Logical bucket name (e.g. "qblink-ai") */
  bucket: string;
  /** Maximum requests allowed per window */
  maxRequests: number;
  /** Window duration in milliseconds */
  windowMs: number;
  /** Optional short burst cap */
  burstMax?: number;
  /** Burst window in milliseconds */
  burstWindowMs?: number;
}

export interface FirewallConfig {
  /** Allowed HTTP methods (OPTIONS is always allowed) */
  allowedMethods?: string[];
  /** Maximum request body size in bytes (default 65536 = 64KB) */
  maxBodyBytes?: number;
  /** Require application/json Content-Type on POST/PUT/PATCH */
  requireJson?: boolean;
}

interface WindowEntry {
  timestamps: number[];
  lastSeen: number;
}

const stores = new Map<string, Map<string, WindowEntry>>();
let lastPrune = Date.now();

function getStore(bucket: string): Map<string, WindowEntry> {
  let store = stores.get(bucket);
  if (!store) {
    store = new Map<string, WindowEntry>();
    stores.set(bucket, store);
  }
  return store;
}

function pruneOldEntries(now: number, maxAgeMs: number) {
  if (now - lastPrune < 60_000) return;
  lastPrune = now;
  for (const store of stores.values()) {
    for (const [key, entry] of store.entries()) {
      if (now - entry.lastSeen > maxAgeMs) {
        store.delete(key);
      }
    }
  }
}

export function getClientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "unknown";
}

const BLOCKED_UA_PATTERNS = [
  /sqlmap/i,
  /nikto/i,
  /nmap/i,
  /masscan/i,
  /zgrab/i,
  /gobuster/i,
  /dirbuster/i,
  /nuclei/i,
  /wpscan/i,
  /acunetix/i,
  /nessus/i,
];

const WAF_BODY_PATTERNS = [
  /<\s*script\b/i,
  /javascript\s*:/i,
  /\bonerror\s*=/i,
  /\bonload\s*=/i,
  /\bunion\s+(?:all\s+)?select\b/i,
  /;\s*(?:drop|truncate|alter)\s+table\b/i,
  /\.\.[/\\]\.\.[/\\]/,
];

export interface SecurityResult {
  blocked: Response | null;
  rawBody: string;
  headers: Record<string, string>;
}

/**
 * Combined Application Firewall + Sliding-Window Rate Limiter for Supabase Edge Functions.
 * Returns `{ blocked: Response }` if the request should be rejected, or `{ blocked: null, rawBody, headers }`
 * with `X-RateLimit-*` and `SECURITY_HEADERS` to merge into the response.
 */
export async function enforceSecurity(
  req: Request,
  corsHeaders: Record<string, string>,
  rateLimit: RateLimitConfig,
  firewall: FirewallConfig = {},
): Promise<SecurityResult> {
  const baseHeaders = { ...corsHeaders, ...SECURITY_HEADERS };
  const allowedMethods = firewall.allowedMethods ?? ["POST"];
  const maxBodyBytes = firewall.maxBodyBytes ?? 65_536;
  const requireJson = firewall.requireJson ?? true;

  if (req.method === "OPTIONS") {
    return { blocked: null, rawBody: "", headers: baseHeaders };
  }

  // 1. Firewall: Method allowlist
  if (!allowedMethods.includes(req.method)) {
    return {
      blocked: new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { ...baseHeaders, "Content-Type": "application/json", Allow: ["OPTIONS", ...allowedMethods].join(", ") },
      }),
      rawBody: "",
      headers: baseHeaders,
    };
  }

  // 2. Firewall: Block known scanner / attack user-agents
  const ua = req.headers.get("user-agent") ?? "";
  if (BLOCKED_UA_PATTERNS.some((re) => re.test(ua))) {
    return {
      blocked: new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...baseHeaders, "Content-Type": "application/json" },
      }),
      rawBody: "",
      headers: baseHeaders,
    };
  }

  // 3. Firewall: Content-Type enforcement
  if (requireJson && ["POST", "PUT", "PATCH"].includes(req.method)) {
    const ct = (req.headers.get("content-type") ?? "").toLowerCase();
    if (!ct.includes("application/json")) {
      return {
        blocked: new Response(JSON.stringify({ error: "Unsupported Media Type: application/json required" }), {
          status: 415,
          headers: { ...baseHeaders, "Content-Type": "application/json" },
        }),
        rawBody: "",
        headers: baseHeaders,
      };
    }
  }

  // 4. Firewall: Content-Length & body size guard
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = Number(contentLengthHeader);
    if (Number.isFinite(declared) && declared > maxBodyBytes) {
      return {
        blocked: new Response(JSON.stringify({ error: "Payload too large" }), {
          status: 413,
          headers: { ...baseHeaders, "Content-Type": "application/json" },
        }),
        rawBody: "",
        headers: baseHeaders,
      };
    }
  }

  // 5. Rate limiting (sliding window + optional burst cap per IP)
  const now = Date.now();
  pruneOldEntries(now, Math.max(rateLimit.windowMs, 120_000));
  const ip = getClientIp(req);
  const store = getStore(rateLimit.bucket);
  const entry = store.get(ip) ?? { timestamps: [], lastSeen: now };
  const windowStart = now - rateLimit.windowMs;
  entry.timestamps = entry.timestamps.filter((t) => t > windowStart);

  const burstExceeded =
    rateLimit.burstMax &&
    rateLimit.burstWindowMs &&
    entry.timestamps.filter((t) => t > now - rateLimit.burstWindowMs!).length >= rateLimit.burstMax;

  const limitExceeded = entry.timestamps.length >= rateLimit.maxRequests;

  if (limitExceeded || burstExceeded) {
    const oldestInWindow = entry.timestamps[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldestInWindow + (burstExceeded ? rateLimit.burstWindowMs! : rateLimit.windowMs) - now) / 1000),
    );
    const rlHeaders = {
      ...baseHeaders,
      "Content-Type": "application/json",
      "Retry-After": String(retryAfterSec),
      "X-RateLimit-Limit": String(rateLimit.maxRequests),
      "X-RateLimit-Remaining": "0",
      "X-RateLimit-Reset": String(Math.ceil((oldestInWindow + rateLimit.windowMs) / 1000)),
    };
    return {
      blocked: new Response(
        JSON.stringify({
          error: "Too many requests. Please slow down and try again shortly.",
          retryAfterSeconds: retryAfterSec,
        }),
        { status: 429, headers: rlHeaders },
      ),
      rawBody: "",
      headers: rlHeaders,
    };
  }

  entry.timestamps.push(now);
  entry.lastSeen = now;
  store.set(ip, entry);

  const remaining = Math.max(0, rateLimit.maxRequests - entry.timestamps.length);
  const resetAt = Math.ceil(((entry.timestamps[0] ?? now) + rateLimit.windowMs) / 1000);
  const responseHeaders: Record<string, string> = {
    ...baseHeaders,
    "X-RateLimit-Limit": String(rateLimit.maxRequests),
    "X-RateLimit-Remaining": String(remaining),
    "X-RateLimit-Reset": String(resetAt),
  };

  // 6. Firewall: Read & inspect body
  const rawBody = await req.text();
  if (new TextEncoder().encode(rawBody).length > maxBodyBytes) {
    return {
      blocked: new Response(JSON.stringify({ error: "Payload too large" }), {
        status: 413,
        headers: { ...responseHeaders, "Content-Type": "application/json" },
      }),
      rawBody: "",
      headers: responseHeaders,
    };
  }

  if (WAF_BODY_PATTERNS.some((re) => re.test(rawBody))) {
    return {
      blocked: new Response(JSON.stringify({ error: "Request blocked by security policy" }), {
        status: 403,
        headers: { ...responseHeaders, "Content-Type": "application/json" },
      }),
      rawBody: "",
      headers: responseHeaders,
    };
  }

  return { blocked: null, rawBody, headers: responseHeaders };
}
