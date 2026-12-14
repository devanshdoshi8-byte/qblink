import { getOpenState } from "@/lib/operatingHours";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { getChosenPortalRole } from "@/lib/auth/authService";
import { Search, Star, Users, LogOut, MapPin, ArrowLeft, ArrowRight, UtensilsCrossed, X, Clock, Zap, Ticket, User, Phone as PhoneIcon, Calendar, Lock } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SkeletonCardGrid, SkeletonStatGrid, SkeletonPageHeader } from "@/components/skeletons/DashboardSkeletons";
import { Skeleton } from "@/components/ui/skeleton";
import EmptyState from "@/components/EmptyState";
import { toast } from "sonner";
import logo from "@/assets/qblink-logo.png";
import { CATEGORIES, getCategoryForBusiness, getCategoryByKey } from "@/lib/categories";
import AIAssistant from "@/components/AIAssistant";
import FavoriteBusinesses from "@/components/FavoriteBusinesses";
import NotificationBell from "@/components/customer/NotificationBell";
import UpcomingAppointments from "@/components/customer/UpcomingAppointments";
import CustomerAnalyticsBento from "@/components/customer/CustomerAnalyticsBento";
import { AnimatedNumber } from "@/components/AnimatedNumber";

interface Business {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  address: string | null;
  rating: number | null;
  total_reviews: number | null;
  is_recommended: boolean | null;
  is_featured?: boolean | null;
  is_sponsored?: boolean | null;
  display_rank?: number | null;
  discovery_enabled?: boolean | null;
  remote_joining_enabled?: boolean | null;
  show_live_queue_info?: boolean | null;
  operating_hours?: unknown;
}

interface QueueInfo {
  business_id: string;
  queue_id: string;
  status: string;
  est_time: number;
  waiting: number;
}

interface QueueOption {
  id: string;
  name: string;
  status: string;
  est_time: number;
  waiting: number;
}

interface ActiveTicket {
  id: string;
  queue_id: string;
  business_id: string;
  business_name: string;
  queue_name: string;
  token_number: number;
  status: string;
  joined_at?: string | null;
  served_at?: string | null;
}

const CustomerDashboard = () => {
  const { user, loading: authLoading, signOut } = useAuth();
  const { role, loading: roleLoading } = useUserRole();
  const navigate = useNavigate();
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileDob, setProfileDob] = useState("");
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editDob, setEditDob] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [queueMap, setQueueMap] = useState<Record<string, QueueInfo>>({});
  const [queuesByBiz, setQueuesByBiz] = useState<Record<string, QueueOption[]>>({});
  const [pickerBiz, setPickerBiz] = useState<Business | null>(null);
  const [selectedQueueByBiz, setSelectedQueueByBiz] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem("qblink:selectedQueueByBiz") || "{}");
    } catch { return {}; }
  });
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [activeTickets, setActiveTickets] = useState<ActiveTicket[]>([]);
  const [pastTickets, setPastTickets] = useState<ActiveTicket[]>([]);
  const [tokenTab, setTokenTab] = useState<"current" | "past">("current");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth/signin");
    if (!roleLoading && user && role === "business" && getChosenPortalRole() !== "customer") {
      navigate("/dashboard");
    }
  }, [user, role, authLoading, roleLoading, navigate]);

  useEffect(() => {
    if (user) {
      supabase
        .from("customer_profiles")
        .select("full_name, phone, date_of_birth")
        .eq("user_id", user.id)
        .maybeSingle()
        .then(({ data }) => {
          const name =
            data?.full_name ||
            (user.user_metadata?.full_name as string) ||
            user.email?.split("@")[0] ||
            "";
          setProfileName(name);
          setProfilePhone(data?.phone ?? "");
          setProfileDob(data?.date_of_birth ?? "");
        });
    }
  }, [user]);

  const openProfileModal = () => {
    setEditName(profileName);
    setEditPhone(profilePhone);
    setEditDob(profileDob);
    setNewPassword("");
    setConfirmNewPassword("");
    setShowProfileModal(true);
  };

  const handleChangePassword = async () => {
    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error("Passwords do not match");
      return;
    }
    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setNewPassword("");
      setConfirmNewPassword("");
      toast.success("Password updated");
    } catch (err: any) {
      toast.error(err?.message || "Could not update password");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmedName = editName.trim();
    if (!trimmedName) {
      toast.error("Please enter your name");
      return;
    }
    setSavingProfile(true);
    try {
      const payload = {
        full_name: trimmedName,
        phone: editPhone.trim() || null,
        date_of_birth: editDob || null,
        updated_at: new Date().toISOString(),
      };
      const { data: existing } = await supabase
        .from("customer_profiles")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();

      const { error } = existing?.id
        ? await supabase.from("customer_profiles").update(payload).eq("id", existing.id)
        : await supabase.from("customer_profiles").insert({ ...payload, user_id: user.id });

      if (error) throw error;

      await supabase.auth.updateUser({ data: { full_name: trimmedName } }).catch(() => {});

      setProfileName(trimmedName);
      setProfilePhone(editPhone.trim());
      setProfileDob(editDob);
      setShowProfileModal(false);
      toast.success("Profile updated");
    } catch (err: any) {
      toast.error(err?.message || "Could not update profile");
    } finally {
      setSavingProfile(false);
    }
  };

  useEffect(() => {
    fetchData();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        fetchData();
      }, 1500);
    };
    const channel = supabase
      .channel("customer-businesses")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "queue_live_signals" }, scheduleRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "queues" }, scheduleRefresh)
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    fetchData();
    const ticketChannel = supabase
      .channel(`customer-tickets-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "queue_visitors", filter: `customer_user_id=eq.${user.id}` },
        fetchData,
      )
      .subscribe();
    return () => { supabase.removeChannel(ticketChannel); };
  }, [user?.id]);

  const rememberQueue = (businessId: string, queueId: string) => {
    setSelectedQueueByBiz(prev => {
      const next = { ...prev, [businessId]: queueId };
      try {
        localStorage.setItem("qblink:selectedQueueByBiz", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== "qblink:selectedQueueByBiz") return;
      try {
        setSelectedQueueByBiz(JSON.parse(e.newValue || "{}"));
      } catch {
        setSelectedQueueByBiz({});
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Auto-fallback: if the remembered queue for any business is no longer
  // active (closed/paused by staff), drop the remembered selection and let
  // the UI fall back to the first active queue. Notify the user once.
  useEffect(() => {
    const stale: string[] = [];
    Object.entries(selectedQueueByBiz).forEach(([bizId, qid]) => {
      const list = queuesByBiz[bizId];
      if (!list || list.length === 0) return; // not loaded yet
      const stillActive = list.some(x => x.id === qid && x.status === "active");
      if (!stillActive) stale.push(bizId);
    });
    if (stale.length === 0) return;
    setSelectedQueueByBiz(prev => {
      const next = { ...prev };
      stale.forEach(id => delete next[id]);
      try { localStorage.setItem("qblink:selectedQueueByBiz", JSON.stringify(next)); } catch {}
      return next;
    });
    stale.forEach(bizId => {
      const biz = businesses.find(b => b.id === bizId);
      const fallback = (queuesByBiz[bizId] || []).find(x => x.status === "active");
      if (fallback) {
        toast.info(`Switched to ${fallback.name}`, {
          description: `${biz?.name || "Your previous queue"} closed your earlier queue.`,
        });
      }
    });
    // If the picker modal is open and the remembered queue for that business
    // just went stale, the modal will simply re-render with the remaining
    // active queues — no need to close it.
  }, [queuesByBiz, selectedQueueByBiz, businesses]);

  // If the picker modal is open and no queues remain active for that
  // business, close the modal automatically.
  useEffect(() => {
    if (!pickerBiz) return;
    const activeLeft = (queuesByBiz[pickerBiz.id] || []).filter(x => x.status === "active");
    if (activeLeft.length === 0) {
      toast.info(`${pickerBiz.name} has no open queues right now.`);
      setPickerBiz(null);
    }
  }, [queuesByBiz, pickerBiz]);

  const fetchData = async () => {
    const [
      { data: bizRaw, error: bizErr },
      { data: queues, error: qErr },
      { data: visitors, error: visErr },
    ] = await Promise.all([
      supabase
        .from("businesses")
        .select("*")
        .order("is_sponsored" as any, { ascending: false })
        .order("is_featured" as any, { ascending: false })
        .order("is_recommended", { ascending: false })
        .order("display_rank" as any, { ascending: false })
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("queues")
        .select("id, business_id, name, status, estimated_service_time, parent_queue_id, queue_type, table_size" as any)
        .limit(1000),
      (supabase as any)
        .from("queue_visitors_public")
        .select("queue_id, status")
        .eq("status", "waiting")
        .limit(2000),
    ]);
    const err = bizErr || qErr || visErr;
    if (err) {
      toast.error("Failed to load live venues: " + err.message);
      return;
    }
    // Respect Customer Discovery: hide businesses that have opted out.
    const biz = (bizRaw || []).filter((b: any) => b.discovery_enabled !== false);

    const map: Record<string, QueueInfo> = {};
    const byBiz: Record<string, QueueOption[]> = {};
    // Queues are an internal concept. Customers only see COUNTERS (parent queues).
    // Restaurant table-size sub-queues (parent_queue_id != null) are hidden here
    // and their waiting counts roll up into their parent counter.
    const waitingByQueue: Record<string, number> = {};
    (visitors || []).forEach((v: any) => {
      waitingByQueue[v.queue_id] = (waitingByQueue[v.queue_id] || 0) + 1;
    });
    const parents = (queues || []).filter((q: any) => !q.parent_queue_id);
    const childrenByParent: Record<string, any[]> = {};
    (queues || []).forEach((q: any) => {
      if (q.parent_queue_id) {
        (childrenByParent[q.parent_queue_id] = childrenByParent[q.parent_queue_id] || []).push(q);
      }
    });
    parents.forEach((q: any) => {
      const ownWaiting = waitingByQueue[q.id] || 0;
      const childWaiting = (childrenByParent[q.id] || []).reduce(
        (sum, c) => sum + (waitingByQueue[c.id] || 0),
        0,
      );
      const waiting = ownWaiting + childWaiting;
      (byBiz[q.business_id] = byBiz[q.business_id] || []).push({
        id: q.id,
        name: (q as any).name || "Counter",
        status: q.status,
        est_time: q.estimated_service_time || 5,
        waiting,
      });
      if (!map[q.business_id] || q.status === "active") {
        map[q.business_id] = {
          business_id: q.business_id,
          queue_id: q.id,
          status: q.status,
          est_time: q.estimated_service_time || 5,
          waiting,
        };
      }
    });

    setBusinesses(biz);
    setQueueMap(map);
    setQueuesByBiz(byBiz);

    if (user?.id) {
      const { data: myTickets } = await (supabase as any)
        .from("queue_visitors")
        .select("id, queue_id, token_number, status, joined_at, served_at")
        .eq("customer_user_id", user.id)
        .order("joined_at", { ascending: false })
        .limit(50);

      const qLookup = new Map<string, any>((queues || []).map((q: any) => [q.id, q]));
      const bLookup = new Map<string, any>((bizRaw || []).map((b: any) => [b.id, b]));
      const resolvedAll: ActiveTicket[] = (myTickets || []).map((t: any) => {
        const qRow = qLookup.get(t.queue_id);
        const bRow = qRow ? bLookup.get(qRow.business_id) : null;
        return {
          id: t.id,
          queue_id: t.queue_id,
          business_id: qRow?.business_id || "",
          business_name: bRow?.name || "Business",
          queue_name: qRow?.name || "Queue",
          token_number: t.token_number,
          status: t.status,
          joined_at: t.joined_at ?? null,
          served_at: t.served_at ?? null,
        };
      });
      setActiveTickets(resolvedAll.filter((t) => t.status === "waiting" || t.status === "called"));
      setPastTickets(resolvedAll.filter((t) => t.status !== "waiting" && t.status !== "called"));
    } else {
      setActiveTickets([]);
      setPastTickets([]);
    }

    setLoading(false);
  };

  const activeTicketByBiz = useMemo(() => {
    const map: Record<string, ActiveTicket> = {};
    activeTickets.forEach((t) => {
      if (t.business_id && !map[t.business_id]) {
        map[t.business_id] = t;
      }
    });
    return map;
  }, [activeTickets]);

  // Count businesses per category for grid badges.
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    businesses.forEach(b => {
      const c = getCategoryForBusiness(b.category);
      counts[c.key] = (counts[c.key] ?? 0) + 1;
    });
    return counts;
  }, [businesses]);

  const activeCat = activeCategory ? getCategoryByKey(activeCategory) : null;

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return businesses.filter(b => {
      if (activeCat) {
        if (getCategoryForBusiness(b.category).key !== activeCat.key) return false;
      }
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.category?.toLowerCase().includes(q) ||
        b.address?.toLowerCase().includes(q)
      );
    });
  }, [businesses, activeCat, search]);

  if (authLoading || loading) return (
    <div className="min-h-screen soft-bg">
      <header className="bg-card/80 backdrop-blur border-b border-border sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-4">
          <Skeleton className="h-9 w-9 rounded-lg" />
          <Skeleton className="hidden sm:block h-4 w-20" />
          <Skeleton className="flex-1 max-w-xl h-10 rounded-xl" />
          <Skeleton className="h-9 w-9 rounded-full" />
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <SkeletonPageHeader />
        <div className="flex gap-2 mb-6 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-24 rounded-full shrink-0" />
          ))}
        </div>
        <SkeletonStatGrid count={4} className="mb-6" />
        <SkeletonCardGrid count={6} />
      </main>
    </div>
  );

  return (
    <div className="min-h-screen soft-bg">
      <header className="bg-card/90 border-b border-border sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2 shrink-0 min-h-[44px] min-w-[44px] justify-center sm:justify-start">
            <img src={logo} alt="Qblink" className="h-8 w-8 rounded-lg object-contain" />
            <span className="font-bold text-foreground hidden sm:block">Qblink</span>
          </Link>
          <div className="flex-1 max-w-md lg:max-w-xl relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search places or areas…"
              className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl bg-background border border-border text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div className="flex items-center gap-1.5 ml-auto">
            <NotificationBell />
            <button
              type="button"
              onClick={openProfileModal}
              title="Edit profile"
              aria-label="Edit profile"
              className="flex w-9 h-9 rounded-full bg-primary items-center justify-center text-primary-foreground text-xs font-bold hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary/40 transition-opacity cursor-pointer"
            >
              {profileName?.[0]?.toUpperCase() || "C"}
            </button>
            <button onClick={signOut} className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl hover:bg-muted transition-colors" title="Sign out" aria-label="Sign out">
              <LogOut className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-7 sm:space-y-8">
        {!activeCat && !search && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
              <div>
                <h1 className="text-2xl md:text-3xl font-bold text-foreground tracking-tight">
                  Hi {profileName?.split(" ")[0] || "there"}
                </h1>
                <p className="text-sm text-muted-foreground mt-1">
                  Your queue activity and live venues nearby
                </p>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap">
                {CATEGORIES.map(c => {
                  const count = categoryCounts[c.key] ?? 0;
                  return (
                    <button
                      key={c.key}
                      onClick={() => setActiveCategory(c.key)}
                      className="min-h-[40px] shrink-0 px-3.5 py-2 rounded-xl bg-card card-shadow hover:border-primary/40 border border-transparent text-xs font-bold text-foreground transition-colors inline-flex items-center gap-1.5"
                    >
                      <span>{c.label}</span>
                      <span className="text-muted-foreground font-semibold">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <section aria-label="Your tokens" className="space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-lg sm:text-xl font-bold text-foreground flex items-center gap-2">
                  <Ticket className="w-5 h-5 text-primary" />
                  <span>Your Tokens</span>
                </h2>
                <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-muted border border-border">
                  <button
                    type="button"
                    onClick={() => setTokenTab("current")}
                    className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      tokenTab === "current"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Current ({activeTickets.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTokenTab("past")}
                    className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      tokenTab === "past"
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Past ({pastTickets.length})
                  </button>
                </div>
              </div>

              {tokenTab === "current" ? (
                activeTickets.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {activeTickets.map((t) => (
                      <Link
                        key={t.id}
                        to={`/join/${t.queue_id}`}
                        className="group bg-card rounded-2xl p-5 card-shadow border border-primary/25 hover:border-primary/60 flex items-center justify-between gap-4 transition-all"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-primary/15 text-primary">
                              #{t.token_number}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-bold capitalize ${
                                t.status === "called"
                                  ? "bg-warning-soft text-warning"
                                  : "bg-success-soft text-success"
                              }`}
                            >
                              {t.status}
                            </span>
                          </div>
                          <p className="font-bold text-foreground text-base truncate">
                            {t.business_name}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {t.queue_name}
                            {t.joined_at
                              ? ` · ${new Date(t.joined_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                              : ""}
                          </p>
                        </div>
                        <span className="min-h-[40px] shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold group-hover:opacity-90 transition-opacity">
                          <span className="w-2 h-2 rounded-full bg-primary-foreground animate-pulse" aria-hidden="true" />
                          <span>Live Wait</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="bg-card rounded-2xl p-6 card-shadow border border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-foreground">No current tokens</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Join any live venue below to track your turn here.
                      </p>
                    </div>
                    {pastTickets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setTokenTab("past")}
                        className="min-h-[38px] self-start sm:self-auto px-3.5 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-muted transition-colors"
                      >
                        View {pastTickets.length} past {pastTickets.length === 1 ? "token" : "tokens"}
                      </button>
                    )}
                  </div>
                )
              ) : pastTickets.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {pastTickets.map((t) => {
                    const timestamp = t.served_at || t.joined_at;
                    const badgeClass =
                      t.status === "served"
                        ? "bg-success-soft text-success"
                        : t.status === "skipped"
                          ? "bg-warning-soft text-warning"
                          : "bg-muted text-muted-foreground";
                    return (
                      <div
                        key={t.id}
                        className="bg-card rounded-2xl p-5 card-shadow border border-border/70 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-muted text-foreground">
                              #{t.token_number}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-xs font-bold capitalize ${badgeClass}`}>
                              {t.status.replace(/_/g, " ")}
                            </span>
                          </div>
                          <p className="font-bold text-foreground text-base truncate">
                            {t.business_name}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {t.queue_name}
                            {timestamp
                              ? ` · ${new Date(timestamp).toLocaleDateString([], { month: "short", day: "numeric" })} ${new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                              : ""}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-card rounded-2xl p-6 card-shadow border border-border/60">
                  <p className="text-sm font-semibold text-foreground">No past tokens yet</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Your completed and skipped queue visits will appear here.
                  </p>
                </div>
              )}
            </section>

            {/* Bold Admin-style Bento Grid: Left = Personal Analytics, Right = Live Near You */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-8 min-w-0 flex flex-col">
                {user && <CustomerAnalyticsBento userId={user.id} />}
              </div>
              <div className="lg:col-span-4 min-w-0 flex flex-col">
                <LiveDiscoveryBento
                  businesses={businesses}
                  queueMap={queueMap}
                  queuesByBiz={queuesByBiz}
                  selectedQueueByBiz={selectedQueueByBiz}
                  activeTicketByBiz={activeTicketByBiz}
                />
              </div>
            </div>

            <UpcomingAppointments
              businesses={businesses.map((b) => ({ id: b.id, name: b.name }))}
              customerName={profileName}
            />

            <div className="flex items-center justify-between">
              <h2 className="text-lg sm:text-xl font-bold text-foreground">Recommended places</h2>
            </div>
          </>
        )}

        {(activeCat || search) && (
          <div className="flex items-center gap-3 mb-6">
            <button
              onClick={() => { setActiveCategory(null); setSearch(""); }}
              className="w-9 h-9 rounded-xl bg-card card-shadow flex items-center justify-center hover:bg-muted"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4 text-foreground" />
            </button>
            <div>
              <h1 className="text-xl font-bold text-foreground">
                {activeCat ? activeCat.label : `Results for "${search}"`}
              </h1>
              <p className="text-xs text-muted-foreground">{filtered.length} places</p>
            </div>
          </div>
        )}

        {filtered.length === 0 && (activeCat || search) ? (
          <div className="py-10 bg-card rounded-2xl card-shadow">
            <EmptyState
              icon={Search}
              title="No matches yet"
              description={search
                ? `We couldn't find any business matching "${search}" in your area right now.`
                : "No businesses in this category are live on Qblink yet — check back soon."}
              cta={{ label: "Browse all categories", onClick: () => { setActiveCategory(null); setSearch(""); } }}
              tip="Try a broader keyword like 'cafe' or 'clinic', or tap a category chip above."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(activeCat || search
              ? filtered
              : businesses.filter(b => b.is_sponsored || b.is_featured || b.is_recommended)
            ).map(b => {
              const q = queueMap[b.id];
              const openState = getOpenState(b.operating_hours);
              const isClosedByHours = openState.status === "closed" || openState.status === "holiday";
              const isActive = q?.status === "active" && !isClosedByHours;
              const cat = getCategoryForBusiness(b.category);
              const showPickup = cat.supportsPickup;
              return (
                <div key={b.id} className="bg-card rounded-2xl p-5 card-shadow flex flex-col gap-3.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs px-2.5 py-0.5 rounded-full font-medium ${isActive ? "bg-success-soft text-success" : "bg-muted text-muted-foreground"}`}>
                      {isClosedByHours ? (
                        openState.label
                      ) : isActive ? (
                        b.show_live_queue_info === false
                          ? "Open"
                          : <><AnimatedNumber value={q.waiting} suffix=" waiting" invertHighlight /></>
                      ) : q ? "Queue closed" : "No queue"}
                    </span>
                    {b.is_sponsored ? (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                        Sponsored
                      </span>
                    ) : b.is_featured ? (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-info-soft text-info font-medium">
                        Featured
                      </span>
                    ) : b.is_recommended && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-warning-soft text-warning font-medium inline-flex items-center gap-1">
                        <Star className="w-3 h-3 fill-current" /> Top Pick
                      </span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <h3 className="font-bold text-foreground text-base truncate">{b.name}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5 truncate">{b.category || cat.label}</p>
                  </div>

                  <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    {b.address && <span className="inline-flex items-center gap-1 truncate"><MapPin className="w-3 h-3 shrink-0" /> {b.address}</span>}
                    {b.rating && (b.total_reviews ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Star className="w-3 h-3 fill-warning text-warning" /> {b.rating}
                      </span>
                    )}
                    {q && isActive && b.show_live_queue_info !== false && <span>~<AnimatedNumber value={q.waiting * q.est_time} suffix="m" invertHighlight /></span>}
                  </div>

                  <div className="space-y-2 mt-auto">
                    {activeTicketByBiz[b.id] ? (
                      <Link
                        to={`/join/${activeTicketByBiz[b.id].queue_id}`}
                        className="w-full min-h-[44px] text-center bg-primary text-primary-foreground py-2.5 rounded-xl text-sm font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5"
                      >
                        <Ticket className="w-4 h-4" /> Open Ticket (#{activeTicketByBiz[b.id].token_number})
                      </Link>
                    ) : isActive ? (() => {
                      const activeQs = (queuesByBiz[b.id] || []).filter(x => x.status === "active");
                      const remembered = selectedQueueByBiz[b.id];
                      const rememberedStillActive = remembered && activeQs.some(x => x.id === remembered);
                      if (activeQs.length > 1 && !rememberedStillActive) {
                        return (
                          <button
                            onClick={() => setPickerBiz(b)}
                            className="w-full text-center bg-primary text-primary-foreground py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5"
                          >
                            <Users className="w-4 h-4" /> Choose Counter ({activeQs.length})
                          </button>
                        );
                      }
                      const targetId = rememberedStillActive
                        ? remembered!
                        : (!b.id.startsWith("demo-") && q?.queue_id ? q.queue_id : b.id);
                      const targetName = activeQs.find(x => x.id === targetId)?.name;
                      return (
                        <div className="space-y-1.5">
                          <Link
                            to={`/join/${targetId}`}
                            className="w-full text-center bg-primary text-primary-foreground py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5"
                          >
                            <Users className="w-4 h-4" /> Join {targetName || "Counter"}
                          </Link>
                          {activeQs.length > 1 && (
                            <button
                              onClick={() => setPickerBiz(b)}
                              className="w-full text-center text-xs text-primary hover:underline"
                            >
                              Change counter ({activeQs.length} available)
                            </button>
                          )}
                        </div>
                      );
                    })() : (
                      <button disabled className="w-full bg-muted text-muted-foreground py-2.5 rounded-xl text-sm font-medium cursor-not-allowed">
                        {isClosedByHours ? openState.label : q?.status === "closed" ? "Queue Closed" : "Queue Inactive"}
                      </button>
                    )}
                    {showPickup && (
                      <Link
                        to={`/pickup/${b.id}`}
                        className="w-full text-center bg-card border border-primary/40 text-primary py-2.5 rounded-xl text-sm font-semibold hover:bg-primary/5 transition-colors flex items-center justify-center gap-1.5"
                      >
                        <UtensilsCrossed className="w-4 h-4" /> Order pickup
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
      <AIAssistant mode="customer" />

      <Dialog open={showProfileModal} onOpenChange={setShowProfileModal}>
        <DialogContent className="sm:max-w-md rounded-2xl border-border bg-card text-foreground p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-foreground">Profile Details</DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSaveProfile} className="space-y-4 pt-1">
            <div className="flex items-center gap-3 rounded-xl bg-muted/40 border border-border px-3.5 py-2.5">
              <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-bold shrink-0">
                {(editName || profileName)?.[0]?.toUpperCase() || "C"}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">{editName || profileName || "Customer"}</p>
                <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Full Name</label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Phone Number</label>
              <div className="relative">
                <PhoneIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="e.g. +91 98765 43210"
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Date of Birth</label>
              <div className="relative">
                <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="date"
                  value={editDob}
                  onChange={(e) => setEditDob(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:bg-muted transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
              >
                {savingProfile ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>

          <div className="border-t border-border pt-4 mt-2 space-y-3">
            <p className="text-sm font-semibold text-foreground">Change Password</p>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 6 characters)"
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Confirm new password"
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-xl bg-background border border-border text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <button
              type="button"
              onClick={handleChangePassword}
              disabled={changingPassword || !newPassword}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-primary/40 bg-primary/10 text-primary text-sm font-semibold hover:bg-primary/15 transition-colors disabled:opacity-50"
            >
              {changingPassword ? "Updating password..." : "Update Password"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
      {pickerBiz && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          onClick={() => setPickerBiz(null)}
        >
          <div
            className="bg-card rounded-2xl card-shadow w-full max-w-md p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="font-bold text-foreground">Choose a counter</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{pickerBiz.name} has multiple counters open</p>
              </div>
              <button
                onClick={() => setPickerBiz(null)}
                className="p-1.5 rounded-lg hover:bg-muted"
                aria-label="Close"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <div className="space-y-2">
              {(queuesByBiz[pickerBiz.id] || [])
                .filter(qq => qq.status === "active")
                .map(qq => (
                  <Link
                    key={qq.id}
                    to={`/join/${qq.id}`}
                    onClick={() => {
                      rememberQueue(pickerBiz.id, qq.id);
                      try {
                        sessionStorage.setItem("qblink:switchedQueue", JSON.stringify({ queueId: qq.id, queueName: qq.name }));
                      } catch {}
                      toast.success(`Switched to ${qq.name}`, {
                        description: `Taking you to ${pickerBiz.name}'s ${qq.name}…`,
                      });
                      setPickerBiz(null);
                    }}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-border hover:border-primary hover:bg-primary/5 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground text-sm truncate">{qq.name}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-2">
                        <span className="flex items-center gap-1"><Users className="w-3 h-3" /> <AnimatedNumber value={qq.waiting} suffix=" waiting" invertHighlight /></span>
                        <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> ~<AnimatedNumber value={qq.waiting * qq.est_time} suffix="m" invertHighlight /></span>
                      </p>
                    </div>
                    <ArrowRight className="w-4 h-4 text-primary shrink-0" />
                  </Link>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomerDashboard;

// ===== Live Discovery Bento =====
const LiveDiscoveryBento = ({
  businesses,
  queueMap,
  queuesByBiz,
  selectedQueueByBiz,
  activeTicketByBiz,
}: {
  businesses: Business[];
  queueMap: Record<string, QueueInfo>;
  queuesByBiz: Record<string, QueueOption[]>;
  selectedQueueByBiz: Record<string, string>;
  activeTicketByBiz: Record<string, ActiveTicket>;
}) => {
  const live = useMemo(() => {
    return businesses
      .map((b) => {
        const q = queueMap[b.id];
        if (!q || q.status !== "active") return null;
        const st = getOpenState(b.operating_hours);
        if (st.status === "closed" || st.status === "holiday") return null;
        return {
          biz: b,
          waiting: q.waiting,
          wait: q.waiting * q.est_time,
          queueId: q.queue_id,
          showLive: b.show_live_queue_info !== false,
          remoteJoin: b.remote_joining_enabled !== false,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a!.wait - b!.wait) as Array<{
      biz: Business;
      waiting: number;
      wait: number;
      queueId: string;
      showLive: boolean;
      remoteJoin: boolean;
    }>;
  }, [businesses, queueMap]);

  const top = live.slice(0, 4);

  return (
    <div className="bg-card rounded-2xl p-5 card-shadow space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-foreground">Live near you</h2>
          <p className="text-xs text-muted-foreground">Shortest wait right now</p>
        </div>
        <Zap className="w-4 h-4 text-primary" />
      </div>

      {top.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2">
          No active queues nearby at the moment.
        </p>
      ) : (
        <div className="divide-y divide-border">
          {top.map((row) => {
            const existing = activeTicketByBiz[row.biz.id];
            const activeQs = (queuesByBiz[row.biz.id] || []).filter(
              (x) => x.status === "active"
            );
            const remembered = selectedQueueByBiz[row.biz.id];
            const targetId = existing
              ? existing.queue_id
              : activeQs.find((x) => x.id === remembered)?.id ||
                (!row.biz.id.startsWith("demo-") ? row.queueId : row.biz.id);
            return (
              <div
                key={row.biz.id}
                className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground truncate">
                    {row.biz.name}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {existing
                      ? `In queue · Token #${existing.token_number}`
                      : row.showLive
                      ? `~${row.wait}m · ${row.waiting} waiting`
                      : "Open"}
                  </p>
                </div>
                <Link
                  to={`/join/${targetId}`}
                  className="min-h-[40px] inline-flex items-center px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 shrink-0"
                >
                  {existing ? "Open" : row.remoteJoin ? "Join" : "Visit"}
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
