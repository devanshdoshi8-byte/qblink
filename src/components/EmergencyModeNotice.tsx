import React from "react";
import { TriangleAlert } from "lucide-react";
import { EMERGENCY_COPY } from "@/lib/emergencyMode";

export type EmergencyNoticeContext = "waiting" | "prejoin" | "called" | "display" | "compact";

interface EmergencyModeNoticeProps {
  variant?: "full" | "compact";
  context?: EmergencyNoticeContext;
  className?: string;
}

/**
 * Shared Emergency Mode notice component.
 * Uses semantic destructive tokens from src/index.css.
 * Announces state changes politely without flashing, sirens, or pulsing red overlays.
 */
export const EmergencyModeNotice: React.FC<EmergencyModeNoticeProps> = ({
  variant = "full",
  context = "waiting",
  className = "",
}) => {
  if (variant === "compact" || context === "compact") {
    return (
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-[6px] rounded-full bg-destructive text-destructive-foreground px-[10px] py-[4px] text-xs font-semibold leading-none whitespace-nowrap max-w-full ${className}`}
      >
        <TriangleAlert className="w-[14px] h-[14px] shrink-0" aria-hidden="true" />
        <span className="truncate">{EMERGENCY_COPY.label}</span>
      </span>
    );
  }

  const body =
    context === "prejoin" || context === "display"
      ? EMERGENCY_COPY.preJoinBody
      : context === "called"
      ? EMERGENCY_COPY.calledBody
      : EMERGENCY_COPY.waitingBody;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-left break-words ${className}`}
    >
      <div className="flex flex-col items-start gap-[6px]">
        <span className="inline-flex items-center gap-[6px] rounded-full bg-destructive text-destructive-foreground px-[10px] py-[4px] text-xs font-semibold leading-tight max-w-full">
          <TriangleAlert className="w-[14px] h-[14px] shrink-0" aria-hidden="true" />
          <span>{EMERGENCY_COPY.label}</span>
        </span>
        <p className="text-xs sm:text-sm text-foreground leading-snug">{body}</p>
      </div>
    </div>
  );
};

export default EmergencyModeNotice;
