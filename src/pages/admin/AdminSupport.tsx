import { useEffect, useState } from "react";
import { toast } from "sonner";
import AdminLayout from "@/components/admin/AdminLayout";
import GlideSelect from "@/components/reactbits/GlideSelect";
import { supabase } from "@/integrations/supabase/client";
import { MessageSquare, Mail, Bug, Lightbulb, Briefcase, Star, Calendar, HelpCircle } from "lucide-react";

const TABS = [
  { key: "all", label: "All", icon: MessageSquare },
  { key: "general", label: "General", icon: Mail },
  { key: "bug", label: "Bugs", icon: Bug },
  { key: "feedback", label: "Feedback", icon: Star },
  { key: "feature_request", label: "Feature ideas", icon: Lightbulb },
  { key: "investor", label: "Investors", icon: Briefcase },
  { key: "partnership", label: "Partners", icon: Briefcase },
  { key: "demo", label: "Demos", icon: Calendar },
  { key: "support", label: "Support", icon: HelpCircle },
];

const AdminSupport = () => {
  const [rows, setRows] = useState<any[]>([]);
  const [tab, setTab] = useState("all");

  useEffect(() => { fetchAll(); }, [tab]);
  const fetchAll = async () => {
    let q = supabase.from("contact_submissions").select("*").order("created_at", { ascending: false }).limit(500);
    if (tab !== "all") q = q.eq("category", tab);
    const { data, error } = await q;
    if (error) {
      toast.error("Failed to load support submissions: " + error.message);
      return;
    }
    setRows(data || []);
  };

  const setCategory = async (id: string, category: string) => {
    const { error } = await supabase.from("contact_submissions").update({ category }).eq("id", id);
    if (error) {
      toast.error("Failed to update category: " + error.message);
      return;
    }
    fetchAll();
  };

  return (
    <AdminLayout>
      <div className="mb-6 flex items-center gap-3"><MessageSquare className="w-6 h-6 text-primary" />
        <div><h1 className="text-2xl md:text-3xl font-bold text-foreground">Support Center</h1>
        <p className="text-sm text-muted-foreground">Unified inbox: bugs, feedback, feature ideas, demo requests and more.</p></div>
      </div>
      <div className="flex gap-2 overflow-x-auto mb-4 pb-2">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.key} onClick={() => setTab(t.key)} className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm whitespace-nowrap ${tab === t.key ? "bg-primary text-primary-foreground font-semibold" : "bg-card text-foreground hover:bg-muted"}`}>
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>
      <div className="bg-card rounded-2xl card-shadow divide-y divide-border">
        {rows.length === 0 ? <p className="p-8 text-center text-sm text-muted-foreground">No submissions in this category.</p> :
          rows.map((r) => (
            <div key={r.id} className="p-4 flex flex-col md:flex-row md:items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center flex-wrap gap-2 mb-1">
                  <span className="text-sm font-semibold text-foreground">{r.name || "Anonymous"}</span>
                  <span className="text-xs text-muted-foreground break-all">· {r.email}</span>
                  <span className="ml-auto text-[10px] uppercase font-bold bg-primary/10 text-primary px-2 py-0.5 rounded-full">{r.category}</span>
                </div>
                {r.subject && <p className="text-sm font-medium text-foreground mb-1">{r.subject}</p>}
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{r.message}</p>
                <p className="text-[10px] text-muted-foreground mt-2">{new Date(r.created_at).toLocaleString()}{r.source ? ` · via ${r.source}` : ""}</p>
              </div>
              <GlideSelect
                size="sm"
                align="right"
                value={r.category}
                onChange={(val) => setCategory(r.id, val)}
                ariaLabel="Ticket category"
                menuWidth={160}
                options={TABS.filter((t) => t.key !== "all").map((t) => ({
                  value: t.key,
                  label: t.label,
                }))}
              />
            </div>
          ))}
      </div>
    </AdminLayout>
  );
};

export default AdminSupport;