export type CalmFlowLang = "en" | "hi" | "mr";

// Strictly excludes ambiguous characters (0, O, 1, I, L)
export const PASS_CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";
export const PASS_CODE_DIGITS = "23456789";

export function generateCalmFlowPassCode(existing?: Set<string>): string {
  for (let i = 0; i < 30; i++) {
    const l = PASS_CODE_LETTERS[Math.floor(Math.random() * PASS_CODE_LETTERS.length)];
    const d = PASS_CODE_DIGITS[Math.floor(Math.random() * PASS_CODE_DIGITS.length)];
    const code = `${l}${d}`;
    if (!existing || !existing.has(code)) return code;
  }
  const l = PASS_CODE_LETTERS[Math.floor(Math.random() * PASS_CODE_LETTERS.length)];
  const d1 = PASS_CODE_DIGITS[Math.floor(Math.random() * PASS_CODE_DIGITS.length)];
  const d2 = PASS_CODE_DIGITS[Math.floor(Math.random() * PASS_CODE_DIGITS.length)];
  return `${l}${d1}${d2}`;
}

/**
 * Null-safe display helper: uses opaque CalmFlow pass_code when present,
 * otherwise falls back cleanly to `#token_number` for legacy queues.
 */
export function formatDisplayCode(visitor: {
  pass_code?: string | null;
  token_number?: number | null;
}): string {
  if (visitor.pass_code && visitor.pass_code.trim()) {
    return visitor.pass_code.trim().toUpperCase();
  }
  return `#${visitor.token_number ?? 0}`;
}

export interface EtaWindowResult {
  minMins: number;
  maxMins: number;
  label: string;
}

/**
 * Computes a buffered CalmFlow wait-time window (+20% clinic buffer) and
 * enforces the Monotonic UX Guard (locks the lowest shown window while
 * `emergencyActive` is false so normal waits never regress visually).
 */
export function computeCalmFlowEtaWindow(params: {
  aheadEffectiveCount: number;
  avgServiceMins: number;
  lowestShownMin?: number | null;
  emergencyActive?: boolean;
}): EtaWindowResult {
  const { aheadEffectiveCount, avgServiceMins, lowestShownMin, emergencyActive } = params;
  const base = Math.max(0, aheadEffectiveCount) * Math.max(1, avgServiceMins);
  const buffered = Math.round(base * 1.2);
  let minMins = Math.max(0, Math.floor(buffered / 5) * 5);

  if (
    !emergencyActive &&
    typeof lowestShownMin === "number" &&
    lowestShownMin >= 0 &&
    minMins > lowestShownMin
  ) {
    minMins = lowestShownMin;
  }

  const maxMins = minMins === 0 ? 5 : minMins + 5;
  const label = minMins === 0 ? "~0–5 min" : `~${minMins}–${maxMins} min`;
  return { minMins, maxMins, label };
}

export const CALMFLOW_TEXT: Record<
  CalmFlowLang,
  {
    langLabel: string;
    yourPass: string;
    headToClinic: string;
    enterCabin: string;
    waitingCalm: string;
    emergencyBanner: string;
    breakBanner: string;
    estimatedWindow: string;
  }
> = {
  en: {
    langLabel: "EN",
    yourPass: "Your Pass",
    headToClinic: "Head to Clinic",
    enterCabin: "Enter Cabin",
    waitingCalm: "Spot Confirmed",
    emergencyBanner: "Doctor is attending an urgent case — your spot is safe and your window has been updated.",
    breakBanner: "Doctor is on a short 10–15 min break — your spot is safe.",
    estimatedWindow: "Estimated Window",
  },
  hi: {
    langLabel: "हिंदी",
    yourPass: "आपका पास",
    headToClinic: "क्लिनिक की ओर निकलें",
    enterCabin: "केबिन में आएं",
    waitingCalm: "नंबर सुरक्षित है",
    emergencyBanner: "डॉक्टर एक अत्यावश्यक मरीज देख रहे हैं — आपका नंबर सुरक्षित है और समय अपडेट कर दिया गया है।",
    breakBanner: "डॉक्टर 10–15 मिनट के छोटे ब्रेक पर हैं — आपका नंबर सुरक्षित है।",
    estimatedWindow: "अनुमानित समय",
  },
  mr: {
    langLabel: "मराठी",
    yourPass: "तुमचा पास",
    headToClinic: "क्लिनिककडे निघा",
    enterCabin: "केबिनमध्ये या",
    waitingCalm: "तुमचा नंबर सुरक्षित आहे",
    emergencyBanner: "डॉक्टर एका तातडीच्या रुग्णावर उपचार करत आहेत — तुमचा नंबर सुरक्षित आहे.",
    breakBanner: "डॉक्टर १०–१५ मिनिटांच्या छोट्या ब्रेकवर आहेत — तुमचा नंबर सुरक्षित आहे.",
    estimatedWindow: "अंदाजे वेळ",
  },
};
