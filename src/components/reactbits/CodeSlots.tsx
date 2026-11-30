import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

export type CodeSlotsStatus = "idle" | "success" | "error";

export interface CodeSlotsProps {
  length?: number;
  value?: string;
  status?: CodeSlotsStatus;
  onChange?: (code: string) => void;
  onComplete?: (code: string) => void | Promise<void>;
  accentColor?: string;
  inkColor?: string;
  slotColor?: string;
  digitColor?: string;
  dangerColor?: string;
  slotSize?: number;
  gap?: number;
  radius?: number;
  bounce?: number;
  settle?: number;
  rise?: number;
  cascade?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
}

export const CodeSlots: React.FC<CodeSlotsProps> = ({
  length = 6,
  value,
  status = "idle",
  onChange,
  onComplete,
  accentColor = "hsl(var(--primary))",
  inkColor = "hsl(var(--foreground))",
  slotColor = "hsl(var(--background))",
  digitColor = "hsl(var(--foreground))",
  dangerColor = "hsl(var(--destructive))",
  slotSize = 44,
  gap = 8,
  radius = 12,
  bounce = 0.2,
  settle = 0.3,
  rise = 8,
  cascade = 20,
  disabled = false,
  autoFocus = false,
  className = "",
}) => {
  const prefersReducedMotion = useReducedMotion();
  const isControlled = value !== undefined;
  const [internal, setInternal] = useState<string[]>(() => Array(length).fill(""));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const completedRef = useRef<string | null>(null);

  const digits = isControlled
    ? Array.from({ length }, (_, i) => value[i] ?? "")
    : internal;

  useEffect(() => {
    if (autoFocus) {
      refs.current[0]?.focus();
    }
  }, [autoFocus]);

  const commit = (nextDigits: string[]) => {
    if (!isControlled) setInternal(nextDigits);
    const code = nextDigits.join("");
    onChange?.(code);
    if (nextDigits.every((d) => d.length === 1) && code.length === length) {
      if (completedRef.current !== code) {
        completedRef.current = code;
        void onComplete?.(code);
      }
    } else {
      completedRef.current = null;
    }
  };

  const handleDigitChange = (idx: number, raw: string) => {
    if (disabled) return;
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[idx] = "";
      commit(next);
      return;
    }

    // Handle multi-char paste directly into a slot
    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < cleaned.length && idx + i < length; i++) {
        next[idx + i] = cleaned[i];
      }
      commit(next);
      const targetFocus = Math.min(idx + cleaned.length, length - 1);
      refs.current[targetFocus]?.focus();
      return;
    }

    const next = [...digits];
    next[idx] = cleaned[0];
    commit(next);
    if (idx < length - 1) {
      refs.current[idx + 1]?.focus();
    }
  };

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (e.key === "Backspace") {
      if (!digits[idx] && idx > 0) {
        e.preventDefault();
        const next = [...digits];
        next[idx - 1] = "";
        commit(next);
        refs.current[idx - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && idx > 0) {
      e.preventDefault();
      refs.current[idx - 1]?.focus();
    } else if (e.key === "ArrowRight" && idx < length - 1) {
      e.preventDefault();
      refs.current[idx + 1]?.focus();
    }
  };

  const borderForStatus =
    status === "error"
      ? dangerColor
      : status === "success"
        ? "hsl(var(--success))"
        : accentColor;

  return (
    <div
      className={`flex items-center justify-center ${className}`}
      style={{ gap: `${gap}px` }}
      role="group"
      aria-label={`${length}-digit verification code`}
    >
      {digits.map((digit, idx) => {
        const filled = digit.length > 0;
        return (
          <motion.div
            key={idx}
            initial={prefersReducedMotion ? false : { opacity: 0, y: rise }}
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : status === "error"
                  ? { opacity: 1, x: [0, -4, 4, -2, 2, 0] }
                  : { opacity: 1, y: 0, scale: filled ? 1 + bounce * 0.12 : 1 }
            }
            transition={{
              duration: settle,
              delay: filled ? 0 : (idx * cascade) / 1000,
              ease: "easeOut",
            }}
          >
            <input
              ref={(el) => {
                refs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? "one-time-code" : "off"}
              maxLength={length}
              disabled={disabled}
              aria-label={`Digit ${idx + 1} of ${length}`}
              value={digit}
              onChange={(e) => handleDigitChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onFocus={(e) => e.currentTarget.select()}
              style={{
                width: `${slotSize}px`,
                height: `${Math.round(slotSize * 1.18)}px`,
                borderRadius: `${radius}px`,
                backgroundColor: slotColor,
                color: digitColor || inkColor,
                borderColor: filled || status !== "idle" ? borderForStatus : "hsl(var(--border))",
              }}
              className="border-2 text-center font-mono text-lg font-bold tabular-nums outline-none transition-colors focus:ring-2 focus:ring-primary/30 disabled:opacity-50"
            />
          </motion.div>
        );
      })}
    </div>
  );
};

export default CodeSlots;
