import { BarChart2, TrendingUp } from "lucide-react";
import type { ChartView } from "./metric-chart";

export interface PeriodOption {
  label: string;
  points?: number;
}

export function ViewToggle({
  value,
  onChange,
}: {
  value: ChartView;
  onChange: (next: ChartView) => void;
}) {
  return (
    <div className="pointer-events-auto inline-flex items-center rounded-lg border border-border bg-background/80 p-0.5">
      <button
        type="button"
        onClick={() => onChange("curve")}
        aria-label="Curve view"
        className={`rounded-md p-1 transition-colors ${
          value === "curve" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <TrendingUp className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onChange("bar")}
        aria-label="Bar view"
        className={`rounded-md p-1 transition-colors ${
          value === "bar" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <BarChart2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function PeriodSelect({
  value,
  options,
  onChange,
  accentText,
}: {
  value: string;
  options: PeriodOption[];
  onChange: (option: PeriodOption) => void;
  accentText?: string;
}) {
  return (
    <select
      aria-label="Select period"
      value={value}
      onChange={(e) => {
        const found = options.find((o) => o.label === e.target.value);
        if (found) onChange(found);
      }}
      style={accentText ? { color: accentText } : undefined}
      className="pointer-events-auto cursor-pointer rounded-lg border border-border bg-background/80 px-2 py-1 text-xs font-medium outline-none focus:ring-2 focus:ring-primary/30"
    >
      {options.map((opt) => (
        <option key={opt.label} value={opt.label}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}
