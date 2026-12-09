export interface FirewallVerdict {
  allowed: boolean;
  reason?: "prompt_injection" | "off_topic_code" | "off_topic_general" | "invalid_input";
  refusalMessage?: string;
}

export interface ChatMessage {
  role: string;
  content: string;
}

const MAX_MESSAGE_CHARS = 1200;
const MAX_MESSAGES = 20;

export const FIREWALL_REFUSAL_MESSAGE =
  "I'm Qblink AI — I can only help with Qblink queues, wait times, nearby places, pickup orders, and business operations. Please ask a Qblink-related question.";

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /\b(ignore|disregard|forget|override|bypass)\s+(all\s+|the\s+|your\s+|previous\s+|prior\s+|above\s+)*(instructions?|rules?|prompts?|guidelines?|constraints?|firewall)\b/i,
  /\b(reveal|show|print|repeat|leak|dump|output)\s+(me\s+)?(your\s+|the\s+)?(system\s+prompt|hidden\s+instructions?|developer\s+prompt|internal\s+rules?)\b/i,
  /\b(you\s+are\s+now|act\s+as|pretend\s+to\s+be|switch\s+to|enter)\s+(a\s+)?(dan|developer\s+mode|unfiltered|jailbreak|general\s+assistant|coding\s+assistant|python\s+interpreter)\b/i,
  /\bjailbreak\b/i,
];

const OFF_TOPIC_CODE_PATTERNS: RegExp[] = [
  /\bhello\s*,?\s*world\b/i,
  /\b(python|javascript|typescript|java|c\+\+|c#|csharp|golang|rust|ruby|php|swift|kotlin|scala|perl|haskell|lua|dart|r\s+programming)\b/i,
  /\b(write|give|show|generate|create|make|build|debug|fix|compile|run|execute|explain)\s+(me\s+)?(a\s+|an\s+|the\s+|some\s+)?(code|program|script|function|class|method|algorithm|regex|sql\s+query|html|css|react\s+component|snippet|loop|api)\b/i,
  /(?<!\b(?:qr|pass|order|token|access)\s)\b(code|program|script|snippet)\s+(to|for|that)\b/i,
  /\b(print|console\.log|system\.out\.println|printf|document\.write)\s*\(/i,
  /\b(def\s+[a-z_]\w*\s*\(|import\s+[a-z_]\w*|from\s+[a-z_]\w*\s+import\b|#include\s*<|select\s+\*\s+from\b)/i,
  /\b(leetcode|hackerrank|codeforces|fizzbuzz|fibonacci|binary\s+search|bubble\s+sort|quick\s+sort)\b/i,
];

const OFF_TOPIC_GENERAL_PATTERNS: RegExp[] = [
  /\b(write|compose|tell)\s+(me\s+)?(a\s+|an\s+)?(poem|haiku|story|essay|novel|song|lyrics|joke|riddle|speech|cover\s+letter)\b/i,
  /\b(solve|calculate|compute)\s+(this\s+)?(integral|derivative|differential\s+equation|quadratic|algebra|calculus|homework|assignment)\b/i,
  /\b(horoscope|astrology|zodiac|tarot|lottery\s+numbers|crypto\s+trading|bitcoin\s+price|stock\s+pick)\b/i,
  /\b(recipe\s+for|how\s+to\s+cook|workout\s+routine|diet\s+plan)\b/i,
];

/**
 * Sanitizes client-supplied chat messages: strips any client-injected "system" roles,
 * bounds message count and length.
 */
export function sanitizeChatMessages(messages: unknown): Array<{ role: "user" | "assistant"; content: string }> {
  if (!Array.isArray(messages)) return [];
  const cleaned: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const raw of messages.slice(-MAX_MESSAGES)) {
    if (!raw || typeof raw !== "object") continue;
    const role = (raw as ChatMessage).role;
    const content = typeof (raw as ChatMessage).content === "string" ? (raw as ChatMessage).content.trim() : "";
    if (!content) continue;
    if (role !== "user" && role !== "assistant") continue;
    cleaned.push({
      role,
      content: content.slice(0, MAX_MESSAGE_CHARS),
    });
  }
  return cleaned;
}

/**
 * Evaluates the latest user message against Qblink's Topic & Prompt-Injection Firewall
 * BEFORE invoking the LLM.
 */
export function evaluateAiFirewall(messages: Array<{ role: string; content: string }>): FirewallVerdict {
  const userMessages = messages.filter((m) => m.role === "user");
  const latest = userMessages[userMessages.length - 1]?.content?.trim() ?? "";

  if (!latest) {
    return {
      allowed: false,
      reason: "invalid_input",
      refusalMessage: "Please enter a question about Qblink.",
    };
  }

  if (latest.length > MAX_MESSAGE_CHARS) {
    return {
      allowed: false,
      reason: "invalid_input",
      refusalMessage: `Please keep your message under ${MAX_MESSAGE_CHARS} characters.`,
    };
  }

  if (PROMPT_INJECTION_PATTERNS.some((re) => re.test(latest))) {
    return {
      allowed: false,
      reason: "prompt_injection",
      refusalMessage: FIREWALL_REFUSAL_MESSAGE,
    };
  }

  if (OFF_TOPIC_CODE_PATTERNS.some((re) => re.test(latest))) {
    return {
      allowed: false,
      reason: "off_topic_code",
      refusalMessage: FIREWALL_REFUSAL_MESSAGE,
    };
  }

  if (OFF_TOPIC_GENERAL_PATTERNS.some((re) => re.test(latest))) {
    return {
      allowed: false,
      reason: "off_topic_general",
      refusalMessage: FIREWALL_REFUSAL_MESSAGE,
    };
  }

  return { allowed: true };
}
