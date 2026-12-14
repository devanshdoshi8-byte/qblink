import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import AdminLayout from "@/components/admin/AdminLayout";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { ShieldCheck, Bell, Settings as SettingsIcon, Database, Lock, Plus, Trash2 } from "lucide-react";

interface AdminEmail { id: string; email: string; added_at: string; }

import { useNavigate } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const AdminSettings = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [admins, setAdmins] = useState<AdminEmail[]>([]);
  const [newEmail, setNewEmail] = useState("");
  const [notif, setNotif] = useState({ alerts: true, weekly: true, growth: false });
  const [platform, setPlatform] = useState({ defaultWait: 5, maxQueue: 100, maintenance: false, allowDemo: true });
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<{ id: string; email: string } | null>(null);
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");

  useEffect(() => {
    fetchAdmins();
    fetchSettings();
  }, []);

  const fetchAdmins = async () => {
    const { data, error } = await supabase.from("admin_emails").select("*").order("added_at", { ascending: true }).limit(200);
    if (error) { toast.error(error.message); return; }
    if (data) setAdmins(data);
  };

  const fetchSettings = async () => {
    const { data, error } = await supabase
      .from("system_settings")
      .select("key, value")
      .in("key", ["admin_notifications", "platform_defaults"]);
    if (error) {
      toast.error("Failed to load settings: " + error.message);
      return;
    }
    for (const row of data || []) {
      if (row.key === "admin_notifications" && row.value && typeof row.value === "object") {
        setNotif((prev) => ({ ...prev, ...(row.value as Record<string, boolean>) }));
      }
      if (row.key === "platform_defaults" && row.value && typeof row.value === "object") {
        setPlatform((prev) => ({ ...prev, ...(row.value as Record<string, any>) }));
      }
    }
  };

  const persistSetting = async (key: string, value: Record<string, unknown>, label: string) => {
    setSettingsSaving(true);
    const { error } = await supabase
      .from("system_settings")
      .upsert({ key, value: value as any }, { onConflict: "key" });
    setSettingsSaving(false);
    if (error) {
      toast.error(`Failed to save ${label}: ${error.message}`);
    } else {
      toast.success(`${label} saved`);
    }
  };

  const updateNotif = (next: typeof notif) => {
    setNotif(next);
    void persistSetting("admin_notifications", next, "Notification preferences");
  };

  const updatePlatform = (next: typeof platform) => {
    setPlatform(next);
    void persistSetting("platform_defaults", next, "Platform defaults");
  };

  const addAdmin = async () => {
    if (!newEmail.includes("@")) { toast.error("Invalid email"); return; }
    const { error } = await supabase.from("admin_emails").insert({ email: newEmail.toLowerCase().trim() });
    if (error) toast.error(error.message); else { toast.success("Admin added"); setNewEmail(""); fetchAdmins(); }
  };

  const requestRemoveAdmin = (id: string, email: string) => {
    if (admins.length <= 1) {
      toast.error("Cannot remove the last remaining admin.");
      return;
    }
    if (user?.email && email.toLowerCase() === user.email.toLowerCase()) {
      toast.error("You cannot remove your own admin account while signed in.");
      return;
    }
    setConfirmRemove({ id, email });
  };

  const removeAdmin = async () => {
    if (!confirmRemove) return;
    const { id, email } = confirmRemove;
    setConfirmRemove(null);
    if (admins.length <= 1) {
      toast.error("Cannot remove the last remaining admin.");
      return;
    }
    if (user?.email && email.toLowerCase() === user.email.toLowerCase()) {
      toast.error("You cannot remove your own admin account while signed in.");
      return;
    }
    const { error } = await supabase.from("admin_emails").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Admin removed"); fetchAdmins(); }
  };

  const changePassword = async () => {
    if (newPass.length < 8) { toast.error("Password must be at least 8 characters"); return; }
    if (newPass !== confirmPass) { toast.error("Passwords do not match"); return; }
    const { error } = await supabase.auth.updateUser({ password: newPass });
    if (error) toast.error(error.message); else { toast.success("Password updated"); setNewPass(""); setConfirmPass(""); }
  };

  return (
    <AdminLayout>
      <div className="mb-6">
        <h1 className="text-2xl md:text-3xl font-bold text-foreground">Admin Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">Configure the Qblink platform and manage admin access</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card icon={<ShieldCheck className="w-5 h-5 text-primary" />} title="Admin Profile">
          <Field label="Email" value={user?.email || ""} disabled />
          <Field label="Role" value="Platform Administrator" disabled />
          <Field label="Account ID" value={user?.id || ""} disabled />
        </Card>

        <Card icon={<Lock className="w-5 h-5 text-primary" />} title="Security">
          <div>
            <label className="text-sm font-medium text-foreground mb-1.5 block">New password</label>
            <input type="password" value={newPass} onChange={e => setNewPass(e.target.value)} placeholder="At least 8 characters" className="input" />
          </div>
          <div>
            <label className="text-sm font-medium text-foreground mb-1.5 block">Confirm new password</label>
            <input type="password" value={confirmPass} onChange={e => setConfirmPass(e.target.value)} placeholder="Re-enter new password" className="input" />
          </div>
          <button type="button" onClick={changePassword} className="bg-card border border-border text-foreground py-2.5 rounded-xl text-sm font-semibold hover:bg-muted">Update Password</button>
          <button type="button" onClick={signOut} className="bg-danger-soft text-danger py-2.5 rounded-xl text-sm font-semibold hover:opacity-85 transition-opacity">Sign Out</button>
        </Card>

        <Card icon={<ShieldCheck className="w-5 h-5 text-primary" />} title="Admin Access Control" wide>
          <p className="text-xs text-muted-foreground -mt-2">These emails have full admin access. Add or remove admins to update access.</p>
          <div className="flex gap-2">
            <input value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="newadmin@example.com" className="input flex-1" />
            <button type="button" onClick={addAdmin} className="bg-primary text-primary-foreground px-4 rounded-xl text-sm font-semibold flex items-center gap-2"><Plus className="w-4 h-4" /> Add</button>
          </div>
          <div className="bg-muted/30 rounded-xl divide-y divide-border">
            {admins.length === 0 && <p className="p-4 text-xs text-muted-foreground text-center">No admins configured</p>}
            {admins.map(a => {
              const isSelf = Boolean(user?.email && a.email.toLowerCase() === user.email.toLowerCase());
              const isLast = admins.length <= 1;
              return (
                <div key={a.id} className="flex items-center justify-between px-4 py-2.5">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {a.email}
                      {isSelf && <span className="ml-2 text-xs text-primary font-semibold">(You)</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">Added {new Date(a.added_at).toLocaleDateString()}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isSelf || isLast}
                    title={isSelf ? "Cannot remove your own admin account" : isLast ? "Cannot remove the last admin" : `Remove ${a.email}`}
                    onClick={() => requestRemoveAdmin(a.id, a.email)}
                    className="p-1.5 rounded-lg hover:bg-danger-soft text-danger disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </Card>

        <Card icon={<Bell className="w-5 h-5 text-primary" />} title="Notifications">
          <Toggle label="System alerts" desc="Critical errors, downtime, security issues" value={notif.alerts} onChange={v => updateNotif({ ...notif, alerts: v })} />
          <Toggle label="Weekly digest" desc="Email summary every Monday" value={notif.weekly} onChange={v => updateNotif({ ...notif, weekly: v })} />
          <Toggle label="Growth milestones" desc="When platform hits new highs" value={notif.growth} onChange={v => updateNotif({ ...notif, growth: v })} />
        </Card>

        <Card icon={<SettingsIcon className="w-5 h-5 text-primary" />} title="Platform Defaults">
          <Field label="Default service time (min)" value={String(platform.defaultWait)} onChange={v => setPlatform({ ...platform, defaultWait: Number(v) || 5 })} />
          <Field label="Max queue size" value={String(platform.maxQueue)} onChange={v => setPlatform({ ...platform, maxQueue: Number(v) || 100 })} />
          <Toggle label="Maintenance mode" desc="Lock the app for everyone except admins" value={platform.maintenance} onChange={v => updatePlatform({ ...platform, maintenance: v })} />
          <Toggle label="Show demo data fallback" desc="Blend demo entries when real data is sparse" value={platform.allowDemo} onChange={v => updatePlatform({ ...platform, allowDemo: v })} />
          <button
            type="button"
            disabled={settingsSaving}
            onClick={() => persistSetting("platform_defaults", platform, "Platform defaults")}
            className="bg-primary text-primary-foreground py-2.5 px-4 rounded-xl text-sm font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {settingsSaving ? "Saving..." : "Save Platform Defaults"}
          </button>
        </Card>

        <Card icon={<Database className="w-5 h-5 text-primary" />} title="Data Export">
          <p className="text-sm text-muted-foreground">Download platform-wide CSV exports from each admin section (Businesses, Customers, Tokens).</p>
          <button type="button" onClick={() => navigate("/admin/exports")} className="bg-card border border-border text-foreground py-2.5 px-4 rounded-xl text-sm font-semibold hover:bg-muted">
            Open exports
          </button>
        </Card>
      </div>

      <AlertDialog open={Boolean(confirmRemove)} onOpenChange={(open) => { if (!open) setConfirmRemove(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove admin access?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmRemove?.email} will immediately lose access to the Qblink Admin Console.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={removeAdmin} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Remove Admin
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <style>{`.input{width:100%;padding:0.625rem 0.875rem;border-radius:0.75rem;background:hsl(var(--background));border:1px solid hsl(var(--border));color:hsl(var(--foreground));font-size:0.875rem}.input:focus{outline:none;box-shadow:0 0 0 2px hsl(var(--primary)/0.3)}.input:disabled{opacity:0.6;cursor:not-allowed}`}</style>
    </AdminLayout>
  );
};

const Card = ({ icon, title, children, wide }: { icon: React.ReactNode; title: string; children: React.ReactNode; wide?: boolean }) => (
  <div className={`bg-card rounded-2xl p-6 card-shadow ${wide ? "lg:col-span-2" : ""}`}>
    <div className="flex items-center gap-2 mb-4">{icon}<h2 className="font-bold text-foreground">{title}</h2></div>
    <div className="flex flex-col gap-3">{children}</div>
  </div>
);

const Field = ({ label, value, onChange, disabled }: { label: string; value: string; onChange?: (v: string) => void; disabled?: boolean }) => (
  <div>
    <label className="text-sm font-medium text-foreground mb-1.5 block">{label}</label>
    <input value={value} onChange={e => onChange?.(e.target.value)} disabled={disabled} className="input" />
  </div>
);

const Toggle = ({ label, desc, value, onChange }: { label: string; desc: string; value: boolean; onChange: (v: boolean) => void }) => (
  <div className="flex items-center justify-between gap-4">
    <div className="flex-1">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <p className="text-xs text-muted-foreground">{desc}</p>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={value}
      aria-label={label}
      onClick={() => onChange(!value)}
      className={`relative w-11 h-6 rounded-full transition-colors ${value ? "bg-primary" : "bg-muted"}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-background rounded-full shadow transition-transform ${value ? "translate-x-5" : ""}`} />
    </button>
  </div>
);

export default AdminSettings;
