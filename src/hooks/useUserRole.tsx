import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ensureRoleAndProfile } from "@/lib/auth/authService";
import { useAuth } from "./useAuth";

export type AppRole = "customer" | "business" | "admin" | null;

export const useUserRole = () => {
  const { user, loading: authLoading } = useAuth();
  const [role, setRole] = useState<AppRole>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    if (authLoading) {
      setLoading(true);
      return;
    }

    if (!user) {
      setRole(null);
      setRoles([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    (async () => {
      try {
        const { data } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id);

        if (cancelled) return;
        const list = (data ?? []).map((r) => r.role).filter(Boolean);
        if (list.length > 0) {
          setRoles(list);
          const primary = list.includes("admin")
            ? "admin"
            : list.includes("business")
            ? "business"
            : (list[0] as AppRole);
          setRole(primary);
          return;
        }

        // Skip auto-provisioning while user is on the Google role-chooser screen
        if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("choose") === "1") {
          setRole(null);
          setRoles([]);
          return;
        }

        // Provision role/profile for first-time Google OAuth sign-ins
        await ensureRoleAndProfile();
        const { data: provisioned } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", user.id);

        if (cancelled) return;
        const provList = (provisioned ?? []).map((r) => r.role).filter(Boolean);
        setRoles(provList);
        setRole((provList[0] as AppRole) ?? null);
      } catch {
        if (!cancelled) {
          setRole(null);
          setRoles([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [user?.id, authLoading]);

  return { role, roles, loading: loading || authLoading };
};
