import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import AdminLayout from "@/components/admin/AdminLayout";
import { AdminConfirmDialog } from "@/components/admin/AdminConfirmDialog";
import { MagicBento } from "@/components/reactbits";
import {
  computeActiveAvgWaitMinutes,
  filterRowsAfterInactivityGap,
  isQueueInactiveForPause,
} from "@/lib/queueInactivity";
import { toast } from "sonner";
import { Pause, Play, RotateCcw, X as XIcon, RefreshCw, Activity, Clock, Users, Trash2, QrCode } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { PrintReadyQRKit } from "@/components/business/PrintReadyQRKit";

interface LiveQueue {
  id: string;
  queue: string;
  business: string;
  status: string;
  current: number;
  waiting: number;
  avgWait: number;
  updated: string;
}

interface EventRow {
  time: string;
  type: string;
  text: string;
  ts: number;
}

const STATUS_CLS: Record<string, string> = {
  active: "bg-success-soft text-success",
  paused: "bg-warning-soft text-warning",
  closed: "bg-muted text-muted-foreground",
};

const AdminQueues = () => {
  const [queues, setQueues] = useState<LiveQueue[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [overallAvgWait, setOverallAvgWait] = useState(0);
  const [qrQueue, setQrQueue] = useState<LiveQueue | null>(null);
  const [confirmDeleteQueue, setConfirmDeleteQueue] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    fetchQueues();
    const channel = supabase.channel("admin-queues")
      .on("postgres_changes", { event: "*", schema: "public", table: "queues" }, fetchQueues)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "queue_live_signals" }, fetchQueues)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const fetchQueues = async () => {
    const [{ data: qs }, { data: bizs }, { data: visitors }, { data: recent }, { data: servedRows }] = await Promise.all([
      supabase.from("queues").select("id, name, status, current_token, business_id, estimated_service_time, updated_at"),
      supabase.from("businesses").select("id, name"),
      supabase.from("queue_visitors").select("queue_id, status").in("status", ["waiting", "checked_in"]),
      supabase.from("queue_visitors").select("queue_id, status, joined_at, called_at, served_at, token_number").order("joined_at", { ascending: false }).limit(40),
      supabase.from("queue_visitors").select("queue_id, joined_at, served_at").eq("status", "served").not("served_at", "is", null),
    ]);

    const bizMap = new Map((bizs || []).map(b => [b.id, b.name]));
    const qNameMap = new Map((qs || []).map(q => [q.id, q.name]));
    const qBizMap = new Map((qs || []).map(q => [q.id, bizMap.get(q.business_id) || "—"]));

    const nowMs = Date.now();
    const staleIds: string[] = [];
    const activeServedAll: any[] = [];

    const real: LiveQueue[] = (qs || []).map(q => {
      const qRecent = (recent || []).filter(v => v.queue_id === q.id);
      const inactive = isQueueInactiveForPause(q, qRecent, nowMs);
      if (inactive) staleIds.push(q.id);
      const effectiveStatus = inactive ? "paused" : q.status;
      const effectiveQueue = { ...q, status: effectiveStatus };
      const qServed = (servedRows || []).filter((v: any) => v.queue_id === q.id);
      const qActiveServed = filterRowsAfterInactivityGap(qServed, effectiveQueue, nowMs);
      activeServedAll.push(...qActiveServed);

      return {
        id: q.id,
        queue: q.name,
        business: bizMap.get(q.business_id) || "—",
        status: effectiveStatus,
        current: q.current_token || 0,
        waiting: (visitors || []).filter(v => v.queue_id === q.id).length,
        avgWait: computeActiveAvgWaitMinutes(qActiveServed, undefined, effectiveQueue, nowMs),
        updated: formatDistanceToNow(new Date(q.updated_at), { addSuffix: true }),
      };
    });
    setOverallAvgWait(computeActiveAvgWaitMinutes(activeServedAll, undefined, undefined, nowMs));
    setQueues(real);

    if (staleIds.length > 0) {
      supabase.from("queues").update({ status: "paused" }).in("id", staleIds).then(() => {});
    }

    // Build live event log from recent visitor activity
    const ev: EventRow[] = [];
    (recent || []).forEach(v => {
      const biz = qBizMap.get(v.queue_id);
      const qn = qNameMap.get(v.queue_id);
      const label = `${biz} · ${qn}`;
      if (v.served_at) ev.push({ ts: new Date(v.served_at).getTime(), time: new Date(v.served_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), type: "served", text: `${label} served token #${v.token_number}` });
      else if (v.called_at) ev.push({ ts: new Date(v.called_at).getTime(), time: new Date(v.called_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), type: "called", text: `${label} called token #${v.token_number}` });
      else ev.push({ ts: new Date(v.joined_at).getTime(), time: new Date(v.joined_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), type: "joined", text: `New customer joined ${label} (#${v.token_number})` });
    });
    ev.sort((a, b) => b.ts - a.ts);
    setEvents(ev.slice(0, 20));
  };

  const action = async (id: string, label: string, status?: string) => {
    if (status) {
      const { error } = await supabase.from("queues").update({ status }).eq("id", id);
      if (error) { toast.error(error.message); return; }
    } else {
      const { error } = await (supabase as any).rpc("reset_queue_for_new_day", { p_queue_id: id });
      if (error) { toast.error(error.message); return; }
    }
    toast.success(label);
    fetchQueues();
  };

  const deleteQueue = (id: string, name: string) => {
    setConfirmDeleteQueue({ id, name });
  };

  const confirmDeleteQueueAction = async () => {
    if (!confirmDeleteQueue) return;
    const { id, name } = confirmDeleteQueue;
    setConfirmDeleteQueue(null);
    const { error: visitorsError } = await supabase.from("queue_visitors").delete().eq("queue_id", id);
    if (visitorsError) { toast.error(visitorsError.message); return; }
    const { error } = await supabase.from("queues").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Deleted ${name}`);
    fetchQueues();
  };

  return (
    <AdminLayout>
      <div className="flex items-start justify-between flex-wrap gap-3 mb-6">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">Queues & Live Activity</h1>
          <p className="text-sm text-muted-foreground mt-1">Real-time view of every queue on the platform</p>
        </div>
        <button onClick={fetchQueues} className="bg-card border border-border text-foreground px-4 py-2 rounded-xl text-sm font-medium hover:bg-muted transition-colors flex items-center gap-2">
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      <div className="mb-6">
        <MagicBento
          columns={4}
          gap={12}
          enableSpotlight
          enableBorderGlow
          clickEffect
          cards={[
            { id: "active-q", icon: <Activity className="w-4 h-4 text-success" />, label: "Active queues", value: queues.filter(q => q.status === "active").length, title: "Running", description: "Queues currently accepting joins." },
            { id: "waiting-all", icon: <Users className="w-4 h-4 text-primary" />, label: "Total waiting", value: queues.reduce((a, q) => a + q.waiting, 0), title: "In line", description: "Total customers waiting across queues." },
            { id: "avg-wait-all", icon: <Clock className="w-4 h-4 text-warning" />, label: "Avg wait (all)", value: `${overallAvgWait}m`, title: "Active avg", description: "Platform active average wait time." },
            { id: "paused-q", icon: <Pause className="w-4 h-4 text-warning" />, label: "Paused", value: queues.filter(q => q.status === "paused").length, title: "Idle / paused", description: "Queues paused manually or after inactivity." },
          ]}
        />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-card rounded-2xl card-shadow overflow-hidden">
          <div className="px-5 py-4 border-b border-border flex items-center justify-between">
            <h2 className="font-semibold text-foreground">Live Queues</h2>
            <span className="text-xs text-muted-foreground flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-success" /> Live
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-left">Queue</th>
                  <th className="px-4 py-3 text-left hidden md:table-cell">Business</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Current</th>
                  <th className="px-4 py-3 text-left">Waiting</th>
                  <th className="px-4 py-3 text-left hidden lg:table-cell">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {queues.map(q => (
                  <tr key={q.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-medium text-foreground">{q.queue}</td>
                    <td className="px-4 py-3 text-muted-foreground hidden md:table-cell">{q.business}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_CLS[q.status] || "bg-muted"}`}>{q.status}</span></td>
                    <td className="px-4 py-3"><span className="px-2 py-0.5 bg-primary/10 text-primary rounded-md text-xs font-semibold">#{q.current}</span></td>
                    <td className="px-4 py-3">{q.waiting}</td>
                    <td className="px-4 py-3 text-muted-foreground hidden lg:table-cell">{q.updated}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button title="View QR Code" aria-label={`View QR code for ${q.queue}`} onClick={() => setQrQueue(q)} className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-primary/10 text-primary"><QrCode className="w-3.5 h-3.5" /></button>
                        {q.status === "active" ? (
                          <button title="Pause" aria-label="Pause" onClick={() => action(q.id, `Paused ${q.queue}`, "paused")} className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-warning-soft text-warning"><Pause className="w-3.5 h-3.5" /></button>
                        ) : (
                          <button title="Resume" aria-label="Resume" onClick={() => action(q.id, `Resumed ${q.queue}`, "active")} className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-success-soft text-success"><Play className="w-3.5 h-3.5" /></button>
                        )}
                        <button title="Reset" aria-label="Reset" onClick={() => action(q.id, `Reset ${q.queue}`)} className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-muted text-muted-foreground"><RotateCcw className="w-3.5 h-3.5" /></button>
                        <button title="Close" aria-label="Close" onClick={() => action(q.id, `Closed ${q.queue}`, "closed")} className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-danger-soft text-danger"><XIcon className="w-3.5 h-3.5" /></button>
                        <button title="Delete" aria-label="Delete" onClick={() => deleteQueue(q.id, q.queue)} className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-danger-soft text-danger"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-card rounded-2xl card-shadow overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="font-semibold text-foreground">Event Log</h2>
            <p className="text-xs text-muted-foreground">Latest activity across the platform</p>
          </div>
          <div className="divide-y divide-border max-h-[420px] overflow-y-auto">
            {events.map((e, i) => (
              <div key={i} className="px-5 py-3 flex items-start gap-3">
                <span className="text-xs text-muted-foreground tabular-nums shrink-0 w-12">{e.time}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground">{e.text}</p>
                  <p className="text-xs text-muted-foreground capitalize mt-0.5">{e.type}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      {qrQueue && (
        <PrintReadyQRKit
          queueId={qrQueue.id}
          queueName={qrQueue.queue}
          businessName={qrQueue.business}
          onClose={() => setQrQueue(null)}
        />
      )}
      <AdminConfirmDialog
        open={Boolean(confirmDeleteQueue)}
        onOpenChange={(open) => { if (!open) setConfirmDeleteQueue(null); }}
        description={`Permanently delete "${confirmDeleteQueue?.name}"? This removes the queue and its visitor history.`}
        onConfirm={confirmDeleteQueueAction}
      />
    </AdminLayout>
  );
};

const Mini = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: any }) => (
  <div className="bg-card rounded-2xl p-4 card-shadow">
    <div className="flex items-center gap-2 mb-2">{icon}<span className="text-xs text-muted-foreground">{label}</span></div>
    <p className="text-2xl font-bold text-foreground">{value}</p>
  </div>
);

export default AdminQueues;
