import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import AdminLayout from "@/components/admin/AdminLayout";
import MagicBento from "@/components/reactbits/MagicBento";
import BorderGlow from "@/components/reactbits/BorderGlow";
import {
  computeActiveAvgWaitMinutes,
  getActiveWaitMinutes,
  isQueueInactiveForPause,
} from "@/lib/queueInactivity";
import { CHART_COLORS, CHART_SERIES } from "@/lib/chartPalette";
import AdminOnboardingChecklist from "@/components/admin/AdminOnboardingChecklist";
import {
  Building2, Users, Activity, UserCheck, Ticket, Clock, CheckCircle,
  TrendingDown, Zap, Flame, Award, AlertTriangle,
} from "lucide-react";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, AreaChart, Area,
} from "recharts";
import { endOfDay, format, startOfDay, subDays } from "date-fns";

const COLORS = CHART_SERIES;

interface Totals {
  businesses: number; customers: number; activeQueues: number;
  visitorsToday: number; tokensToday: number; avgWait: number;
  servedToday: number; dropOffRate: number;
}
interface Insights {
  mostActive?: { name: string; count: number };
  highestWait?: { name: string; wait: number };
  fastestQueue?: { name: string; wait: number };
  topCategory?: { name: string; share: number };
  topDropOff?: { name: string; rate: number };
}

const ZERO: Totals = {
  businesses: 0, customers: 0, activeQueues: 0,
  visitorsToday: 0, tokensToday: 0, avgWait: 0, servedToday: 0, dropOffRate: 0,
};

const AdminOverview = () => {
  const [totals, setTotals] = useState<Totals>(ZERO);
  const [insights, setInsights] = useState<Insights>({});
  const [growth, setGrowth] = useState<{ week: string; businesses: number; customers: number }[]>([]);
  const [categories, setCategories] = useState<{ name: string; value: number }[]>([]);
  const [daily, setDaily] = useState<{ day: string; served: number; queues: number }[]>([]);
  const [hourly, setHourly] = useState<{ hour: string; visitors: number }[]>([]);

  const load = async () => {
    try {
      const today0 = startOfDay(new Date()).toISOString();
      const last90 = subDays(new Date(), 90).toISOString();
      const [
        { count: bizCount },
        { count: custCount },
        { data: queues },
        { data: visitorsToday },
        { data: visitors90 },
        { data: bizAll },
        { data: custAll },
      ] = await Promise.all([
        supabase.from("businesses").select("*", { count: "exact", head: true }),
        supabase.from("customer_profiles").select("*", { count: "exact", head: true }),
        supabase.from("queues").select("id, name, status, business_id, updated_at").limit(10000),
        supabase.from("queue_visitors").select("queue_id, status, joined_at, served_at").gte("joined_at", today0).limit(10000),
        supabase.from("queue_visitors").select("queue_id, status, joined_at, served_at").gte("joined_at", last90).limit(10000),
        supabase.from("businesses").select("id, name, category, created_at").limit(10000),
        supabase.from("customer_profiles").select("created_at").limit(10000),
      ]);

      const qs = queues || [];
      const vToday = visitorsToday || [];
      const v90 = visitors90 || [];
      const bizMap = new Map((bizAll || []).map(b => [b.id, b]));
      const queueBiz = new Map(qs.map(q => [q.id, q.business_id]));
      const queueName = new Map(qs.map(q => [q.id, q.name]));

      const nowMs = Date.now();
      const staleIds: string[] = [];
      const normalizedQueues = qs.map((q) => {
        const qRows = vToday.filter((v) => v.queue_id === q.id);
        const inactive = isQueueInactiveForPause(q, qRows, nowMs);
        if (inactive) staleIds.push(q.id);
        return { ...q, status: inactive ? "paused" : q.status };
      });

      if (staleIds.length > 0) {
        supabase.from("queues").update({ status: "paused" }).in("id", staleIds).then(() => {});
      }

      const active = normalizedQueues.filter(q => q.status === "active").length;
      const served = vToday.filter(v => v.status === "served").length;
      const total = vToday.length;
      const dropped = vToday.filter(v => v.status === "skipped" || v.status === "removed" || v.status === "no_show").length;
      const avgWait = computeActiveAvgWaitMinutes(vToday);

      setTotals({
        businesses: bizCount || 0,
        customers: custCount || 0,
        activeQueues: active,
        visitorsToday: total,
        tokensToday: total,
        avgWait,
        servedToday: served,
        dropOffRate: total ? Math.round((dropped / total) * 1000) / 10 : 0,
      });

      // Insights
      const tokensByBiz: Record<string, number> = {};
      vToday.forEach(v => {
        const bId = queueBiz.get(v.queue_id);
        if (bId) tokensByBiz[bId] = (tokensByBiz[bId] || 0) + 1;
      });
      const mostActiveEntry = Object.entries(tokensByBiz).sort((a, b) => b[1] - a[1])[0];

      const waitByQueue: Record<string, number[]> = {};
      vToday.forEach(v => {
        const [mins] = getActiveWaitMinutes([v]);
        if (mins !== undefined) {
          (waitByQueue[v.queue_id] = waitByQueue[v.queue_id] || []).push(mins);
        }
      });
      const queueAvgs = Object.entries(waitByQueue).map(([qid, arr]) => ({
        qid, avg: arr.reduce((a, b) => a + b, 0) / arr.length,
      })).sort((a, b) => b.avg - a.avg);
      const slowest = queueAvgs[0];
      const fastest = queueAvgs[queueAvgs.length - 1];

      const catCount: Record<string, number> = {};
      (bizAll || []).forEach(b => {
        const c = b.category || "Other";
        catCount[c] = (catCount[c] || 0) + 1;
      });
      const catTotal = Object.values(catCount).reduce((a, b) => a + b, 0) || 1;
      const topCat = Object.entries(catCount).sort((a, b) => b[1] - a[1])[0];

      const dropByBiz: Record<string, { total: number; dropped: number }> = {};
      vToday.forEach(v => {
        const bId = queueBiz.get(v.queue_id);
        if (!bId) return;
        const e = dropByBiz[bId] = dropByBiz[bId] || { total: 0, dropped: 0 };
        e.total++;
        if (v.status === "skipped" || v.status === "removed" || v.status === "no_show") e.dropped++;
      });
      const dropRanked = Object.entries(dropByBiz)
        .filter(([, x]) => x.total >= 3)
        .map(([bId, x]) => ({ bId, rate: (x.dropped / x.total) * 100 }))
        .sort((a, b) => b.rate - a.rate)[0];

      setInsights({
        mostActive: mostActiveEntry ? { name: bizMap.get(mostActiveEntry[0])?.name || "—", count: mostActiveEntry[1] } : undefined,
        highestWait: slowest ? { name: queueName.get(slowest.qid) || "—", wait: Math.round(slowest.avg) } : undefined,
        fastestQueue: fastest && fastest !== slowest ? { name: queueName.get(fastest.qid) || "—", wait: Math.round(fastest.avg) } : undefined,
        topCategory: topCat ? { name: topCat[0], share: Math.round((topCat[1] / catTotal) * 100) } : undefined,
        topDropOff: dropRanked ? { name: bizMap.get(dropRanked.bId)?.name || "—", rate: Math.round(dropRanked.rate * 10) / 10 } : undefined,
      });

      // Growth — last 7 weeks of cumulative businesses + customers
      const weeks: { week: string; businesses: number; customers: number; weekStart: Date }[] = [];
      for (let i = 6; i >= 0; i--) {
        const weekEnd = endOfDay(subDays(new Date(), i * 7));
        const bCount = (bizAll || []).filter(b => new Date(b.created_at) <= weekEnd).length;
        const cCount = (custAll || []).filter(c => new Date(c.created_at) <= weekEnd).length;
        weeks.push({ week: `W${7 - i}`, businesses: bCount, customers: cCount, weekStart: weekEnd });
      }
      setGrowth(weeks);

      // Industry distribution (percent share)
      setCategories(Object.entries(catCount).map(([name, count]) => ({
        name, value: Math.round((count / catTotal) * 100),
      })).sort((a, b) => b.value - a.value));

      // Daily activity — last 7 days, from v90
      const dayBuckets: Record<string, { served: number; queues: Set<string> }> = {};
      for (let i = 6; i >= 0; i--) {
        dayBuckets[format(subDays(new Date(), i), "EEE")] = { served: 0, queues: new Set() };
      }
      const cutoff7 = startOfDay(subDays(new Date(), 6)).getTime();
      v90.filter(v => new Date(v.joined_at).getTime() >= cutoff7).forEach(v => {
        const k = format(new Date(v.joined_at), "EEE");
        if (!dayBuckets[k]) return;
        if (v.status === "served") dayBuckets[k].served++;
        dayBuckets[k].queues.add(v.queue_id);
      });
      setDaily(Object.entries(dayBuckets).map(([day, x]) => ({ day, served: x.served, queues: x.queues.size })));

      // Hourly peak (last 90 days)
      const hourBuckets: Record<number, number> = {};
      for (let h = 0; h < 24; h++) hourBuckets[h] = 0;
      v90.forEach(v => { hourBuckets[new Date(v.joined_at).getHours()]++; });
      setHourly(Object.entries(hourBuckets)
        .filter(([h]) => Number(h) >= 8 && Number(h) <= 21)
        .map(([h, v]) => ({ hour: h, visitors: v })));
    } catch {
      // Keep prior state if transient network error occurs
    }
  };

  useEffect(() => {
    load();
    const channel = supabase.channel("admin-overview")
      .on("postgres_changes", { event: "*", schema: "public", table: "businesses" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "customer_profiles" }, load)
      .on("postgres_changes", { event: "*", schema: "public", table: "queues" }, load)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "queue_live_signals" }, load)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  return (
    <AdminLayout>
      <div className="mb-6 flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">Platform Overview</h1>
          <p className="text-sm text-muted-foreground mt-1">Real-time picture of everything happening on Qblink</p>
        </div>
        <span className="text-xs text-muted-foreground flex items-center gap-1.5 bg-card px-3 py-1.5 rounded-full card-shadow">
          <span className="w-1.5 h-1.5 rounded-full bg-success" /> Live
        </span>
      </div>

      <AdminOnboardingChecklist />

      <MagicBento
        columns={4}
        rowHeight={148}
        gap={12}
        radius={20}
        enableBorderGlow={true}
        enableSpotlight={true}
        spotlightRadius={300}
        clickEffect={true}
        className="mb-6"
        cards={[
          {
            id: "total-businesses",
            label: "Total Businesses",
            title: "Active accounts",
            value: totals.businesses,
            icon: <Building2 className="w-4 h-4 text-primary" />,
          },
          {
            id: "total-customers",
            label: "Total Customers",
            title: "Registered profiles",
            value: totals.customers.toLocaleString(),
            icon: <Users className="w-4 h-4 text-primary" />,
          },
          {
            id: "active-queues",
            label: "Active Queues",
            title: "Live now",
            value: totals.activeQueues,
            accent: true,
            icon: <Activity className="w-4 h-4 text-success" />,
          },
          {
            id: "visitors-today",
            label: "Visitors Today",
            title: "Walk-ins joined",
            value: totals.visitorsToday,
            icon: <UserCheck className="w-4 h-4 text-primary" />,
          },
          {
            id: "tokens-today",
            label: "Tokens Generated",
            title: "Issued today",
            value: totals.tokensToday,
            icon: <Ticket className="w-4 h-4 text-primary" />,
          },
          {
            id: "avg-wait",
            label: "Avg Wait Time",
            title: "Across served tokens",
            value: `${totals.avgWait}m`,
            icon: <Clock className="w-4 h-4 text-warning" />,
          },
          {
            id: "served-today",
            label: "Served Today",
            title: "Completed visits",
            value: totals.servedToday,
            icon: <CheckCircle className="w-4 h-4 text-success" />,
          },
          {
            id: "drop-off-rate",
            label: "Drop-off Rate",
            title: "Skipped or removed",
            value: `${totals.dropOffRate}%`,
            icon: <TrendingDown className="w-4 h-4 text-danger" />,
          },
        ]}
      />

      <div className="grid md:grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <Insight icon={<Flame className="w-4 h-4 text-warning" />} title="Most active business" value={insights.mostActive?.name} sub={insights.mostActive ? `${insights.mostActive.count} tokens today` : "No tokens yet"} />
        <Insight icon={<Clock className="w-4 h-4 text-danger" />} title="Highest wait time" value={insights.highestWait?.name} sub={insights.highestWait ? `${insights.highestWait.wait}m average` : "—"} />
        <Insight icon={<Zap className="w-4 h-4 text-success" />} title="Fastest queue" value={insights.fastestQueue?.name} sub={insights.fastestQueue ? `${insights.fastestQueue.wait}m average` : "—"} />
        <Insight icon={<Award className="w-4 h-4 text-primary" />} title="Top category" value={insights.topCategory?.name} sub={insights.topCategory ? `${insights.topCategory.share}% of businesses` : "—"} />
        <Insight icon={<AlertTriangle className="w-4 h-4 text-warning" />} title="Highest drop-off" value={insights.topDropOff?.name} sub={insights.topDropOff ? `${insights.topDropOff.rate}% drop-off` : "Healthy"} />
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mb-6">
        <ChartCard title="Platform Growth" subtitle="Businesses and customers over the last 7 weeks" className="lg:col-span-2">
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={growth}>
              <defs>
                <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART_COLORS.primary} stopOpacity={0.4} />
                  <stop offset="100%" stopColor={CHART_COLORS.primary} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={CHART_COLORS.secondary} stopOpacity={0.4} />
                  <stop offset="100%" stopColor={CHART_COLORS.secondary} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="week" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} width={32} />
              <Tooltip
                contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "0.75rem", color: "hsl(var(--foreground))" }}
                labelStyle={{ color: "hsl(var(--foreground))", fontWeight: 600 }}
                itemStyle={{ color: "hsl(var(--foreground))" }}
              />
              <Area type="monotone" dataKey="customers" stroke={CHART_COLORS.primary} fill="url(#g1)" strokeWidth={2} />
              <Area type="monotone" dataKey="businesses" stroke={CHART_COLORS.secondary} fill="url(#g2)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Industry Distribution" subtitle="Where Qblink is used most">
          {categories.length === 0 ? <Empty /> : (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={categories} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={3}>
                    {categories.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip
                contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "0.75rem", color: "hsl(var(--foreground))" }}
                labelStyle={{ color: "hsl(var(--foreground))", fontWeight: 600 }}
                itemStyle={{ color: "hsl(var(--foreground))" }}
              />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-1.5 mt-3 text-xs">
                {categories.map((c, i) => (
                  <div key={c.name} className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-muted-foreground">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} /> {c.name}
                    </span>
                    <span className="font-semibold text-foreground">{c.value}%</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </ChartCard>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <ChartCard title="Daily Queue Activity" subtitle="Customers served per day (last 7 days)">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={daily}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="day" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} width={32} />
              <Tooltip
                contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "0.75rem", color: "hsl(var(--foreground))" }}
                labelStyle={{ color: "hsl(var(--foreground))", fontWeight: 600 }}
                itemStyle={{ color: "hsl(var(--foreground))" }}
              />
              <Bar dataKey="served" fill={CHART_COLORS.primary} radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Peak Usage Hours" subtitle="Visitors per hour (last 90 days)">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={hourly}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="hour" stroke="hsl(var(--muted-foreground))" fontSize={12} minTickGap={16} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} width={32} />
              <Tooltip
                contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "0.75rem", color: "hsl(var(--foreground))" }}
                labelStyle={{ color: "hsl(var(--foreground))", fontWeight: 600 }}
                itemStyle={{ color: "hsl(var(--foreground))" }}
              />
              <Line type="monotone" dataKey="visitors" stroke={CHART_COLORS.secondary} strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </AdminLayout>
  );
};

const Kpi = ({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string | number; sub?: string }) => (
  <div className="bg-card rounded-2xl p-4 card-shadow">
    <div className="flex items-center justify-between mb-2">
      <span className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">{icon}</span>
    </div>
    <p className="text-2xl font-bold text-foreground">{value}</p>
    <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
    {sub && <p className="text-[11px] text-success mt-1">{sub}</p>}
  </div>
);

const Insight = ({ icon, title, value, sub }: { icon: React.ReactNode; title: string; value?: string; sub: string }) => (
  <BorderGlow
    backgroundColor="hsl(var(--card))"
    borderRadius={16}
    glowColor="180 54 54"
    colors={["#51c2c2", "#10637f", "#f4f2eb"]}
    className="h-full"
  >
    <div className="p-4 h-full">
      <div className="flex items-center gap-2 mb-2">{icon}<span className="text-xs text-muted-foreground">{title}</span></div>
      <p className="text-sm font-bold text-foreground truncate">{value || "—"}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
    </div>
  </BorderGlow>
);

const ChartCard = ({ title, subtitle, children, className = "" }: { title: string; subtitle: string; children: React.ReactNode; className?: string }) => (
  <BorderGlow
    backgroundColor="hsl(var(--card))"
    borderRadius={16}
    glowColor="180 54 54"
    colors={["#51c2c2", "#10637f", "#f4f2eb"]}
    className={className}
  >
    <div className="p-4 sm:p-5 h-full">
      <h3 className="font-semibold text-foreground">{title}</h3>
      <p className="text-xs text-muted-foreground mb-4">{subtitle}</p>
      {children}
    </div>
  </BorderGlow>
);

const Empty = () => (
  <div className="h-[200px] flex items-center justify-center text-xs text-muted-foreground">No data yet</div>
);

export default AdminOverview;
