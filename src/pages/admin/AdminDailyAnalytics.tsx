import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import AdminLayout from "@/components/admin/AdminLayout";
import GlideSelect from "@/components/reactbits/GlideSelect";
import { MagicBento } from "@/components/reactbits";
import { CHART_COLORS } from "@/lib/chartPalette";
import { supabase } from "@/integrations/supabase/client";
import {
  SkeletonPageHeader,
  SkeletonStatGrid,
  SkeletonChartCard,
} from "@/components/skeletons/DashboardSkeletons";
import { CalendarDays, Download, RefreshCw, AlertTriangle } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";

const PAGE_SIZE = 1000;
const MAX_WAIT_MINS = 180;
const TZ = "Asia/Kolkata";

type RangeKey = "7d" | "14d" | "30d" | "90d" | "all";
type ViewMode = "matrix" | "rows";

interface BizRow {
  id: string;
  name: string;
  category: string | null;
}

interface QueueRow {
  id: string;
  business_id: string;
  name: string;
}

interface VisitorRow {
  queue_id: string;
  status: string;
  joined_at: string;
  called_at: string | null;
  served_at: string | null;
}

interface DayBizBucket {
  date: string;
  bizId: string;
  bizName: string;
  category: string;
  joined: number;
  served: number;
  active: number;
  dropped: number;
  waitSum: number;
  waitCount: number;
}

const istDateFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const shortDateFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: TZ,
  day: "2-digit",
  month: "short",
});

function toIstDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return "";
  return istDateFmt.format(d); // YYYY-MM-DD
}

function formatShortDate(dateKey: string): string {
  if (!dateKey) return "";
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  return shortDateFmt.format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

function escapeCsvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  let str = typeof raw === "object" ? JSON.stringify(raw) : String(raw);
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function getWaitMinutes(v: VisitorRow): number | null {
  if (v.status !== "served" || !v.joined_at) return null;
  const endStr = v.called_at ?? v.served_at;
  if (!endStr) return null;
  const mins = (new Date(endStr).getTime() - new Date(v.joined_at).getTime()) / 60000;
  if (!Number.isFinite(mins) || mins < 0 || mins > MAX_WAIT_MINS) return null;
  return mins;
}

const AdminDailyAnalytics = () => {
  const [range, setRange] = useState<RangeKey>("14d");
  const [selectedBiz, setSelectedBiz] = useState<string>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("matrix");
  const [businesses, setBusinesses] = useState<BizRow[]>([]);
  const [queues, setQueues] = useState<QueueRow[]>([]);
  const [visitors, setVisitors] = useState<VisitorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadError(null);

    try {
      const [{ data: bizData, error: bizErr }, { data: qData, error: qErr }] =
        await Promise.all([
          supabase
            .from("businesses")
            .select("id, name, category")
            .order("name", { ascending: true })
            .limit(1000),
          supabase
            .from("queues")
            .select("id, business_id, name")
            .limit(2000),
        ]);

      const metaErr = bizErr || qErr;
      if (metaErr) throw metaErr;

      let sinceIso: string | null = null;
      if (range !== "all") {
        const days = range === "7d" ? 7 : range === "14d" ? 14 : range === "30d" ? 30 : 90;
        const sinceDate = new Date(Date.now() - (days - 1) * 86400_000);
        const startKey = toIstDateKey(sinceDate);
        sinceIso = `${startKey}T00:00:00+05:30`;
      }

      // Paginate through all matching queue_visitors so no rows are truncated at PostgREST's 1,000-row limit
      const allVisitors: VisitorRow[] = [];
      let from = 0;
      while (true) {
        let query = supabase
          .from("queue_visitors")
          .select("queue_id, status, joined_at, called_at, served_at")
          .order("joined_at", { ascending: false })
          .range(from, from + PAGE_SIZE - 1);
        if (sinceIso) {
          query = query.gte("joined_at", sinceIso);
        }
        const { data: page, error: vErr } = await query;
        if (vErr) throw vErr;
        if (!page?.length) break;
        allVisitors.push(...(page as VisitorRow[]));
        if (page.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
      }

      setBusinesses((bizData || []) as BizRow[]);
      setQueues((qData || []) as QueueRow[]);
      setVisitors(allVisitors);
    } catch (err: any) {
      const msg = err?.message || "Failed to load daily analytics";
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [range]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        loadData(true);
      }, 1500);
    };
    const ch = supabase
      .channel("admin-daily-analytics")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "queue_live_signals" },
        schedule
      )
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(ch);
    };
  }, [loadData]);

  const queueToBiz = useMemo(() => {
    const map = new Map<string, string>();
    queues.forEach((q) => map.set(q.id, q.business_id));
    return map;
  }, [queues]);

  const bizMap = useMemo(() => {
    const map = new Map<string, BizRow>();
    businesses.forEach((b) => map.set(b.id, b));
    return map;
  }, [businesses]);

  const scopedVisitors = useMemo(() => {
    if (selectedBiz === "all") return visitors;
    return visitors.filter((v) => queueToBiz.get(v.queue_id) === selectedBiz);
  }, [visitors, selectedBiz, queueToBiz]);

  // Build date axis (continuous for 7d/14d/30d/90d, or actual distinct dates for "all")
  const dateKeys = useMemo(() => {
    if (range === "all") {
      const set = new Set<string>();
      scopedVisitors.forEach((v) => {
        const k = toIstDateKey(v.joined_at);
        if (k) set.add(k);
      });
      return Array.from(set).sort();
    }
    const days = range === "7d" ? 7 : range === "14d" ? 14 : range === "30d" ? 30 : 90;
    const keys: string[] = [];
    const now = Date.now();
    for (let i = days - 1; i >= 0; i--) {
      keys.push(toIstDateKey(new Date(now - i * 86400_000)));
    }
    return keys;
  }, [range, scopedVisitors]);

  // Aggregate by (date, business)
  const { buckets, dailyTotals, bizSummaries, kpis } = useMemo(() => {
    const bucketMap = new Map<string, DayBizBucket>();
    const dayMap = new Map<string, { date: string; label: string; joined: number; served: number; dropped: number }>();

    dateKeys.forEach((dk) => {
      dayMap.set(dk, {
        date: dk,
        label: formatShortDate(dk),
        joined: 0,
        served: 0,
        dropped: 0,
      });
    });

    let totalJoined = 0;
    let totalServed = 0;
    let waitSumAll = 0;
    let waitCountAll = 0;
    const activeBizIds = new Set<string>();

    scopedVisitors.forEach((v) => {
      const bizId = queueToBiz.get(v.queue_id);
      if (!bizId) return;
      const dk = toIstDateKey(v.joined_at);
      if (!dk) return;
      const biz = bizMap.get(bizId);
      const bizName = biz?.name || "Unknown Business";
      const category = biz?.category || "Other";

      const key = `${dk}__${bizId}`;
      let b = bucketMap.get(key);
      if (!b) {
        b = {
          date: dk,
          bizId,
          bizName,
          category,
          joined: 0,
          served: 0,
          active: 0,
          dropped: 0,
          waitSum: 0,
          waitCount: 0,
        };
        bucketMap.set(key, b);
      }

      b.joined += 1;
      totalJoined += 1;
      activeBizIds.add(bizId);

      let dEntry = dayMap.get(dk);
      if (!dEntry) {
        dEntry = { date: dk, label: formatShortDate(dk), joined: 0, served: 0, dropped: 0 };
        dayMap.set(dk, dEntry);
      }
      dEntry.joined += 1;

      if (v.status === "served") {
        b.served += 1;
        totalServed += 1;
        dEntry.served += 1;
      } else if (v.status === "waiting" || v.status === "checked_in" || v.status === "called" || v.status === "serving") {
        b.active += 1;
      } else {
        b.dropped += 1;
        dEntry.dropped += 1;
      }

      const wm = getWaitMinutes(v);
      if (wm !== null) {
        b.waitSum += wm;
        b.waitCount += 1;
        waitSumAll += wm;
        waitCountAll += 1;
      }
    });

    const sortedBuckets = Array.from(bucketMap.values()).sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return b.joined - a.joined;
    });

    const sortedDailyTotals = Array.from(dayMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    const numDays = Math.max(1, dateKeys.length);
    const targetBusinesses =
      selectedBiz === "all"
        ? businesses
        : businesses.filter((b) => b.id === selectedBiz);

    const summaries = targetBusinesses.map((biz) => {
      const perDay: Record<string, number> = {};
      let total = 0;
      let served = 0;
      let dropped = 0;
      let active = 0;
      let wSum = 0;
      let wCnt = 0;
      let peakDate = "";
      let peakCount = 0;

      sortedBuckets.forEach((bk) => {
        if (bk.bizId !== biz.id) return;
        perDay[bk.date] = bk.joined;
        total += bk.joined;
        served += bk.served;
        dropped += bk.dropped;
        active += bk.active;
        wSum += bk.waitSum;
        wCnt += bk.waitCount;
        if (bk.joined > peakCount) {
          peakCount = bk.joined;
          peakDate = bk.date;
        }
      });

      return {
        bizId: biz.id,
        bizName: biz.name,
        category: biz.category || "Other",
        perDay,
        total,
        avgPerDay: +(total / numDays).toFixed(1),
        peakDate,
        peakCount,
        served,
        dropped,
        active,
        completionPct: total ? Math.round((served / total) * 100) : 0,
        avgWait: wCnt ? Math.round(wSum / wCnt) : 0,
      };
    }).sort((a, b) => b.total - a.total);

    return {
      buckets: sortedBuckets,
      dailyTotals: sortedDailyTotals,
      bizSummaries: summaries,
      kpis: {
        totalJoined,
        totalServed,
        completionPct: totalJoined ? Math.round((totalServed / totalJoined) * 100) : 0,
        avgWait: waitCountAll ? Math.round(waitSumAll / waitCountAll) : 0,
        activeBusinesses: activeBizIds.size,
      },
    };
  }, [scopedVisitors, dateKeys, queueToBiz, bizMap, businesses, selectedBiz]);

  const matrixMax = useMemo(() => {
    let m = 1;
    bizSummaries.forEach((s) => {
      Object.values(s.perDay).forEach((cnt) => {
        if (cnt > m) m = cnt;
      });
    });
    return m;
  }, [bizSummaries]);

  const exportCsv = () => {
    if (!buckets.length) {
      toast.info("No rows to export for this range.");
      return;
    }
    const header = [
      "Date (IST)",
      "Business",
      "Category",
      "Joined",
      "Served",
      "Active",
      "Skipped/No-Show/Removed",
      "Completion %",
      "Avg Wait (min)",
    ];
    const lines = [
      header.map(escapeCsvCell).join(","),
      ...buckets.map((b) =>
        [
          b.date,
          b.bizName,
          b.category,
          b.joined,
          b.served,
          b.active,
          b.dropped,
          b.joined ? Math.round((b.served / b.joined) * 100) : 0,
          b.waitCount ? Math.round(b.waitSum / b.waitCount) : 0,
        ]
          .map(escapeCsvCell)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `daily-business-analytics-${range}-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${buckets.length} daily business rows`);
  };

  if (loading) {
    return (
      <AdminLayout>
        <SkeletonPageHeader />
        <SkeletonStatGrid count={4} className="mb-6 md:grid-cols-4" />
        <SkeletonChartCard height={260} />
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div className="flex items-start gap-3">
          <CalendarDays className="w-6 h-6 text-primary shrink-0 mt-0.5" />
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-foreground">
              Daily Business Analytics
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Real day-to-day queue joins, completions, and wait times per business (IST)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GlideSelect
            size="sm"
            value={selectedBiz}
            onChange={setSelectedBiz}
            ariaLabel="Filter by business"
            menuWidth={240}
            options={[
              { value: "all", label: "All Businesses" },
              ...businesses.map((b) => ({ value: b.id, label: b.name })),
            ]}
          />

          <div className="flex gap-1 bg-card rounded-xl p-1 card-shadow">
            {(["7d", "14d", "30d", "90d", "all"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  range === r
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {r === "all" ? "All" : r}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="min-h-[40px] px-3 rounded-xl bg-card border border-border text-xs font-semibold text-foreground hover:bg-muted inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={exportCsv}
            className="min-h-[40px] px-3 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="mb-6 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 flex items-center justify-between gap-3 flex-wrap"
        >
          <p className="text-sm text-destructive font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => loadData(true)}
            className="px-3 py-1.5 rounded-xl bg-card border border-border text-xs font-semibold hover:bg-muted"
          >
            Retry
          </button>
        </div>
      )}

      <div className="mb-6">
        <MagicBento
          columns={4}
          rowHeight={132}
          gap={12}
          enableSpotlight
          enableBorderGlow
          clickEffect
          cards={[
            {
              id: "daily-joined",
              label: "Total Joined",
              title: range === "all" ? "All recorded days" : `Last ${range}`,
              value: kpis.totalJoined.toLocaleString(),
              description: "Exact visitor rows from queue_visitors.",
            },
            {
              id: "daily-served",
              label: "Total Served",
              title: `${kpis.completionPct}% completion`,
              value: kpis.totalServed.toLocaleString(),
              description: "Visitors marked served in range.",
            },
            {
              id: "daily-wait",
              label: "Avg Wait Time",
              title: "True wait (called - joined)",
              value: `${kpis.avgWait}m`,
              description: "Excludes outliers > 180m.",
            },
            {
              id: "daily-biz",
              label: "Active Businesses",
              title: `Of ${businesses.length} total`,
              value: kpis.activeBusinesses.toString(),
              description: "Businesses with ≥ 1 join in range.",
            },
          ]}
        />
      </div>

      {/* Daily Joins vs Served Chart */}
      <div className="bg-card rounded-2xl p-5 card-shadow mb-6">
        <div className="mb-4">
          <h2 className="font-bold text-foreground">Users Joined vs Served Per Day</h2>
          <p className="text-xs text-muted-foreground">
            Real daily volume in IST ({selectedBiz === "all" ? "All businesses" : bizMap.get(selectedBiz)?.name})
          </p>
        </div>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={dailyTotals}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} />
            <YAxis allowDecimals={false} stroke="hsl(var(--muted-foreground))" fontSize={11} width={36} />
            <Tooltip
              contentStyle={{
                background: "hsl(var(--card))",
                border: "1px solid hsl(var(--border))",
                borderRadius: "0.75rem",
              }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="joined" name="Joined" fill={CHART_COLORS.primary} radius={[4, 4, 0, 0]} />
            <Bar dataKey="served" name="Served" fill="hsl(var(--brand-teal))" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Per-Business Summary Table */}
      <div className="bg-card rounded-2xl card-shadow overflow-hidden mb-6">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 className="font-bold text-foreground">Per-Business Summary</h2>
            <p className="text-xs text-muted-foreground">
              Total joins, average per day, and peak day for each business
            </p>
          </div>
          <span className="text-xs text-muted-foreground font-mono">
            {bizSummaries.length} businesses · {dateKeys.length} days
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[680px]">
            <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Business</th>
                <th className="px-4 py-3 font-semibold text-right">Total Joined</th>
                <th className="px-4 py-3 font-semibold text-right">Avg / Day</th>
                <th className="px-4 py-3 font-semibold">Peak Day</th>
                <th className="px-4 py-3 font-semibold text-right">Served</th>
                <th className="px-4 py-3 font-semibold text-right">Dropped</th>
                <th className="px-4 py-3 font-semibold text-right">Completion</th>
                <th className="px-4 py-3 font-semibold text-right">Avg Wait</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {bizSummaries.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    No businesses found.
                  </td>
                </tr>
              ) : (
                bizSummaries.map((s) => (
                  <tr key={s.bizId} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">{s.bizName}</p>
                      <p className="text-xs text-muted-foreground">{s.category}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-foreground">
                      {s.total}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                      {s.avgPerDay}
                    </td>
                    <td className="px-4 py-3 text-xs text-foreground">
                      {s.peakCount > 0 ? (
                        <span>
                          {formatShortDate(s.peakDate)}{" "}
                          <span className="font-mono font-semibold text-primary">
                            ({s.peakCount})
                          </span>
                        </span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-foreground">
                      {s.served}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                      {s.dropped}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-foreground">
                      {s.completionPct}%
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-foreground">
                      {s.avgWait}m
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Matrix or Detailed Day-by-Day Table */}
      <div className="bg-card rounded-2xl card-shadow overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="font-bold text-foreground">
              {viewMode === "matrix"
                ? "Users Joined Per Day (Business × Date Matrix)"
                : "Day-by-Day Breakdown Log"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {viewMode === "matrix"
                ? "Scroll horizontally to view every day in the selected range"
                : "Exact daily counts for every business with activity"}
            </p>
          </div>
          <div className="flex gap-1 bg-muted/50 rounded-xl p-1">
            <button
              type="button"
              onClick={() => setViewMode("matrix")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                viewMode === "matrix"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Matrix
            </button>
            <button
              type="button"
              onClick={() => setViewMode("rows")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                viewMode === "rows"
                  ? "bg-card text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Detailed Log
            </button>
          </div>
        </div>

        <p className="sm:hidden text-[11px] text-muted-foreground px-4 pt-2 text-right">
          Swipe horizontally to view all columns →
        </p>

        {viewMode === "matrix" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="sticky left-0 z-10 bg-card px-4 py-3 font-semibold min-w-[200px] border-r border-border">
                    Business
                  </th>
                  {dateKeys.map((dk) => (
                    <th
                      key={dk}
                      className="px-2.5 py-3 font-semibold text-center whitespace-nowrap min-w-[58px]"
                      title={dk}
                    >
                      {formatShortDate(dk)}
                    </th>
                  ))}
                  <th className="px-4 py-3 font-semibold text-right border-l border-border whitespace-nowrap">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {bizSummaries.map((s) => (
                  <tr key={s.bizId} className="hover:bg-muted/20">
                    <td className="sticky left-0 z-10 bg-card px-4 py-2.5 font-medium text-foreground border-r border-border truncate max-w-[240px]">
                      {s.bizName}
                    </td>
                    {dateKeys.map((dk) => {
                      const cnt = s.perDay[dk] || 0;
                      const intensity = cnt > 0 ? Math.min(1, cnt / matrixMax) : 0;
                      return (
                        <td
                          key={dk}
                          title={`${s.bizName} on ${dk}: ${cnt} joined`}
                          className="px-2 py-2.5 text-center font-mono"
                          style={
                            cnt > 0
                              ? {
                                  backgroundColor: `hsl(var(--primary) / ${0.12 + intensity * 0.38})`,
                                }
                              : undefined
                          }
                        >
                          <span className={cnt > 0 ? "font-bold text-foreground" : "text-muted-foreground/40"}>
                            {cnt}
                          </span>
                        </td>
                      );
                    })}
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-foreground border-l border-border">
                      {s.total}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-muted/40 border-t border-border font-bold">
                <tr>
                  <td className="sticky left-0 z-10 bg-muted/80 px-4 py-2.5 text-foreground border-r border-border">
                    Daily Total
                  </td>
                  {dateKeys.map((dk) => {
                    const dayObj = dailyTotals.find((d) => d.date === dk);
                    const val = dayObj?.joined || 0;
                    return (
                      <td key={dk} className="px-2 py-2.5 text-center font-mono text-foreground">
                        {val}
                      </td>
                    );
                  })}
                  <td className="px-4 py-2.5 text-right font-mono text-primary border-l border-border">
                    {kpis.totalJoined}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[680px]">
              <thead className="bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date (IST)</th>
                  <th className="px-4 py-3 font-semibold">Business</th>
                  <th className="px-4 py-3 font-semibold text-right">Joined</th>
                  <th className="px-4 py-3 font-semibold text-right">Served</th>
                  <th className="px-4 py-3 font-semibold text-right">Active</th>
                  <th className="px-4 py-3 font-semibold text-right">Dropped</th>
                  <th className="px-4 py-3 font-semibold text-right">Completion</th>
                  <th className="px-4 py-3 font-semibold text-right">Avg Wait</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {buckets.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                      No queue joins recorded in this period.
                    </td>
                  </tr>
                ) : (
                  buckets.map((b) => (
                    <tr key={`${b.date}-${b.bizId}`} className="hover:bg-muted/30">
                      <td className="px-4 py-3 font-mono text-xs text-foreground whitespace-nowrap">
                        {b.date} <span className="text-muted-foreground">({formatShortDate(b.date)})</span>
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">{b.bizName}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-primary">
                        {b.joined}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-foreground">{b.served}</td>
                      <td className="px-4 py-3 text-right font-mono text-muted-foreground">{b.active}</td>
                      <td className="px-4 py-3 text-right font-mono text-muted-foreground">{b.dropped}</td>
                      <td className="px-4 py-3 text-right font-mono text-foreground">
                        {b.joined ? Math.round((b.served / b.joined) * 100) : 0}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-foreground">
                        {b.waitCount ? Math.round(b.waitSum / b.waitCount) : 0}m
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
};

export default AdminDailyAnalytics;
