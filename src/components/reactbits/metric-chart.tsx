import { useId, useMemo, useState } from "react";
import { CHART_COLORS, CHART_SERIES } from "@/lib/chartPalette";

export type ChartView = "curve" | "bar";
export type MetricAccent = "emerald" | "rose" | "neutral" | "teal";

export interface SeriesPoint {
  date: string;
  value: number;
}

export interface MetricSeries {
  name: string;
  data: SeriesPoint[];
  accent?: MetricAccent;
}

export interface ChartSeries {
  name: string;
  data: SeriesPoint[];
  color: string;
}

export const ACCENTS: Record<MetricAccent, { stroke: string; text: string }> = {
  emerald: { stroke: CHART_COLORS.success, text: "hsl(var(--success))" },
  rose: { stroke: CHART_COLORS.danger, text: "hsl(var(--danger))" },
  neutral: { stroke: CHART_COLORS.primary, text: "hsl(var(--primary))" },
  teal: { stroke: CHART_COLORS.primary, text: "hsl(var(--primary))" },
};

export const SERIES_COLORS = CHART_SERIES;

export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return Math.round(value).toLocaleString();
}

interface MetricChartProps {
  series: ChartSeries[];
  view: ChartView;
  defaultIndex?: number;
  valueFormatter: (value: number) => string;
  dateFormatter: (date: string) => string;
}

export function MetricChart({
  series,
  view,
  defaultIndex,
  valueFormatter,
  dateFormatter,
}: MetricChartProps) {
  const gradId = `mc-${useId().replace(/:/g, "")}`;
  const primary = series[0];
  const points = primary?.data ?? [];
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const activeIdx = hoverIdx ?? (defaultIndex !== undefined ? Math.min(defaultIndex, Math.max(0, points.length - 1)) : null);

  const { coords, maxVal, minVal } = useMemo(() => {
    const allVals = series.flatMap((s) => s.data.map((d) => d.value));
    const maxV = allVals.length ? Math.max(...allVals) : 1;
    const minV = allVals.length ? Math.min(...allVals, 0) : 0;
    const span = Math.max(1, maxV - minV);
    const w = 320;
    const h = 160;
    const padY = 22;
    const padX = 10;
    const usableW = w - padX * 2;
    const usableH = h - padY * 2;

    const mapped = series.map((s) => ({
      ...s,
      pts: s.data.map((d, i) => {
        const x = s.data.length <= 1 ? padX + usableW / 2 : padX + (i / (s.data.length - 1)) * usableW;
        const y = padY + usableH - ((d.value - minV) / span) * usableH;
        return { x, y, raw: d };
      }),
    }));
    return { coords: mapped, maxVal: maxV, minVal: minV };
  }, [series]);

  if (!points.length) return null;

  const activePoint = activeIdx !== null ? coords[0]?.pts[activeIdx] : null;
  const barWidth = Math.max(6, Math.min(20, Math.floor(260 / Math.max(1, points.length * 1.6))));

  return (
    <div className="relative h-full w-full select-none">
      <svg
        viewBox="0 0 320 160"
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={primary?.color || CHART_COLORS.primary} stopOpacity={0.28} />
            <stop offset="100%" stopColor={primary?.color || CHART_COLORS.primary} stopOpacity={0} />
          </linearGradient>
        </defs>

        {view === "curve" ? (
          coords.map((s, sIdx) => {
            if (s.pts.length < 2) return null;
            const dLine = s.pts
              .map((p, i) => {
                if (i === 0) return `M ${p.x} ${p.y}`;
                const prev = s.pts[i - 1];
                const cx = (prev.x + p.x) / 2;
                return `C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
              })
              .join(" ");
            const last = s.pts[s.pts.length - 1];
            const first = s.pts[0];
            const dArea = `${dLine} L ${last.x} 160 L ${first.x} 160 Z`;
            return (
              <g key={s.name}>
                {sIdx === 0 && <path d={dArea} fill={`url(#${gradId})`} />}
                <path d={dLine} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinecap="round" />
              </g>
            );
          })
        ) : (
          coords[0]?.pts.map((p, i) => {
            const h = Math.max(4, 148 - p.y);
            const active = i === activeIdx;
            return (
              <rect
                key={p.raw.date + i}
                x={p.x - barWidth / 2}
                y={p.y}
                width={barWidth}
                height={h}
                rx={4}
                fill={primary?.color || CHART_COLORS.primary}
                opacity={active ? 1 : 0.65}
              />
            );
          })
        )}

        {activePoint && (
          <g>
            <line
              x1={activePoint.x}
              x2={activePoint.x}
              y1={12}
              y2={155}
              stroke="hsl(var(--border))"
              strokeDasharray="3 3"
            />
            <circle
              cx={activePoint.x}
              cy={activePoint.y}
              r={4.5}
              fill={primary?.color || CHART_COLORS.primary}
              stroke="hsl(var(--card))"
              strokeWidth={2}
            />
          </g>
        )}

        {coords[0]?.pts.map((p, i) => (
          <rect
            key={`hit-${i}`}
            x={Math.max(0, p.x - 16)}
            y={0}
            width={32}
            height={160}
            fill="transparent"
            className="cursor-pointer"
            onMouseEnter={() => setHoverIdx(i)}
          />
        ))}
      </svg>

      {hoverIdx !== null && activePoint && (
        <div
          className="pointer-events-none absolute top-3 z-20 rounded-xl border border-border bg-card/95 px-2.5 py-1.5 text-[11px] shadow-md"
          style={{
            left: `${Math.min(72, Math.max(12, (activePoint.x / 320) * 100))}%`,
            transform: "translateX(-50%)",
          }}
        >
          <p className="font-semibold text-foreground">{valueFormatter(activePoint.raw.value)}</p>
          <p className="text-muted-foreground">{dateFormatter(activePoint.raw.date)}</p>
        </div>
      )}
      <span className="sr-only">
        Range {valueFormatter(minVal)} to {valueFormatter(maxVal)}
      </span>
    </div>
  );
}
