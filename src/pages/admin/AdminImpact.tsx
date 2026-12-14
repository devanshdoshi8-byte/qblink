import { useEffect, useState } from "react";
import { toast } from "sonner";
import AdminLayout from "@/components/admin/AdminLayout";
import { supabase } from "@/integrations/supabase/client";
import { HeartPulse, Clock, Users, Building2, Activity, Stethoscope, Landmark } from "lucide-react";

const PAGE_SIZE = 1000;
const MAX_VALID_WAIT_MINS = 180;

const AdminImpact = () => {
  const [m, setM] = useState({ totalHours: 0, totalServed: 0, businesses: 0, queues: 0, healthcare: 0, government: 0 });

  useEffect(() => {
    (async () => {
      const [servedCountRes, b, q, hc, gov] = await Promise.all([
        supabase.from("queue_visitors").select("id", { count: "exact", head: true }).eq("status", "served"),
        supabase.from("businesses").select("id", { count: "exact", head: true }),
        supabase.from("queues").select("id", { count: "exact", head: true }).eq("status", "active"),
        supabase.from("queues").select("id, businesses!inner(category)", { count: "exact", head: true }).ilike("businesses.category", "%clinic%"),
        supabase.from("queues").select("id, businesses!inner(category)", { count: "exact", head: true }).ilike("businesses.category", "%government%"),
      ]);
      const err = servedCountRes.error || b.error || q.error || hc.error || gov.error;
      if (err) {
        toast.error("Failed to load impact metrics: " + err.message);
        return;
      }

      // Paginate through all remote/QR served visits (entry_source = "app") to avoid PostgREST's 1,000-row cap
      let totalWaitMinutes = 0;
      let from = 0;
      while (true) {
        const { data: page, error: pageErr } = await supabase
          .from("queue_visitors")
          .select("joined_at, called_at")
          .eq("status", "served")
          .eq("entry_source", "app")
          .not("called_at", "is", null)
          .range(from, from + PAGE_SIZE - 1);
        if (pageErr) {
          toast.error("Failed to load remote wait metrics: " + pageErr.message);
          return;
        }
        if (!page?.length) break;
        for (const row of page) {
          if (!row.joined_at || !row.called_at) continue;
          const mins = (new Date(row.called_at).getTime() - new Date(row.joined_at).getTime()) / 60000;
          if (mins >= 0 && mins <= MAX_VALID_WAIT_MINS) {
            totalWaitMinutes += mins;
          }
        }
        if (page.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
      }

      setM({
        totalHours: Math.round(totalWaitMinutes / 60),
        totalServed: servedCountRes.count || 0,
        businesses: b.count || 0,
        queues: q.count || 0,
        healthcare: hc.count || 0,
        government: gov.count || 0,
      });
    })();
  }, []);

  const cards = [
    { label: "Hours of physical waiting avoided", value: m.totalHours.toLocaleString(), icon: Clock, color: "bg-warning-soft text-warning border border-warning/20" },
    { label: "Customers served", value: m.totalServed.toLocaleString(), icon: Users, color: "bg-info-soft text-info border border-info/20" },
    { label: "Businesses onboarded", value: m.businesses.toLocaleString(), icon: Building2, color: "bg-success-soft text-success border border-success/20" },
    { label: "Active queues", value: m.queues.toLocaleString(), icon: Activity, color: "bg-primary/10 text-primary border border-primary/20" },
    { label: "Healthcare queues", value: m.healthcare.toLocaleString(), icon: Stethoscope, color: "bg-danger-soft text-danger border border-danger/20" },
    { label: "Government queues", value: m.government.toLocaleString(), icon: Landmark, color: "bg-muted text-muted-foreground border border-border" },
  ];

  return (
    <AdminLayout>
      <div className="mb-6 flex items-center gap-3"><HeartPulse className="w-6 h-6 text-primary" />
        <div><h1 className="text-2xl md:text-3xl font-bold text-foreground">Public Health Impact</h1>
          <p className="text-sm text-muted-foreground">Live social-impact metrics demonstrating Qblink's contribution.</p></div>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="bg-card rounded-2xl p-5 card-shadow">
              <div className={`w-10 h-10 rounded-xl ${c.color} flex items-center justify-center mb-3`}><Icon className="w-5 h-5" /></div>
              <p className="text-3xl font-extrabold text-foreground tabular-nums">{c.value}</p>
              <p className="text-xs text-muted-foreground mt-1">{c.label}</p>
            </div>
          );
        })}
      </div>
    </AdminLayout>
  );
};

export default AdminImpact;