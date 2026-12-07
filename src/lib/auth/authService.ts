/**
 * Auth abstraction layer.
 *
 * Google sign-in uses real OAuth via Lovable Cloud managed credentials.
 * There is no client-side OTP generation or verification: verification
 * state is only ever read from the auth server, never asserted by the client.
 */
import { supabase } from "@/integrations/supabase/client";

export type AuthRole = "customer" | "business";
export type PortalRole = AuthRole | "admin";

const ADMIN_GOOGLE_EMAILS = new Set([
  "vihaan9820@gmail.com",
  "devanshdoshi8@gmail.com",
]);

export function isAllowedGoogleAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return ADMIN_GOOGLE_EMAILS.has(email.trim().toLowerCase());
}

export function getChosenPortalRole(): PortalRole | null {
  try {
    const v = sessionStorage.getItem("qblink.chosenRole");
    if (v === "customer" || v === "business" || v === "admin") return v;
  } catch { /* ignore */ }
  return null;
}

export function setChosenPortalRole(role: PortalRole | null): void {
  try {
    if (role) sessionStorage.setItem("qblink.chosenRole", role);
    else sessionStorage.removeItem("qblink.chosenRole");
  } catch { /* ignore */ }
}

/**
 * Direct Supabase Google OAuth sign-in.
 */
export async function signInWithGoogle(role: AuthRole, redirectPath?: string): Promise<void> {
  try {
    sessionStorage.setItem("qblink.pendingRole", role);
    if (redirectPath) sessionStorage.setItem("qblink.pendingNext", redirectPath);
  } catch { /* storage unavailable */ }

  const defaultPath = role === "business" ? "/dashboard" : "/customer-dashboard";
  const redirectTo = redirectPath
    ? `${window.location.origin}${redirectPath}`
    : `${window.location.origin}${defaultPath}`;

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
    },
  });

  if (error) throw error;
}

/**
 * Google OAuth sign-in that returns to /auth/signin?choose=1 so the user can
 * pick Customer, Business, or (for allowlisted emails) Admin.
 */
export async function signInWithGoogleChooser(nextPath?: string): Promise<void> {
  setChosenPortalRole(null);
  const params = new URLSearchParams({ choose: "1" });
  if (nextPath) params.set("next", nextPath);
  const redirectTo = `${window.location.origin}/auth/signin?${params.toString()}`;

  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
    },
  });

  if (error) throw error;
}

/**
 * Idempotently provision the user_roles / customer_profiles rows for the
 * currently signed-in user. Safe to call after any successful sign-in.
 */
export async function ensureRoleAndProfile(explicitRole?: AuthRole): Promise<void> {
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return;

  let role: AuthRole = explicitRole ?? "customer";
  if (!explicitRole) {
    try {
      const stored = sessionStorage.getItem("qblink.pendingRole");
      if (stored === "business" || stored === "customer") role = stored;
    } catch { /* ignore */ }
  }

  const { data: existing } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .limit(1);

  if (!existing || existing.length === 0) {
    await supabase.from("user_roles").insert({ user_id: user.id, role });
    if (role === "customer") {
      await supabase.from("customer_profiles").insert({
        user_id: user.id,
        full_name: (user.user_metadata?.full_name as string) || user.email?.split("@")[0] || "Customer",
      });
    }
  }
}

export const completePostAuth = ensureRoleAndProfile;

/* --------------------- Verification-state helpers ---------------------- */

export interface VerificationStatus {
  signedIn: boolean;
  phoneVerified: boolean;
  emailVerified: boolean;
  phone: string | null;
  primaryEmail: string | null;
}

/**
 * Read verification flags from the auth server. Only server-confirmed
 * timestamps are trusted — client-set metadata is never treated as proof.
 */
export async function getVerificationStatus(): Promise<VerificationStatus> {
  const { data } = await supabase.auth.getUser();
  const u = data.user;
  if (!u) {
    return { signedIn: false, phoneVerified: false, emailVerified: false, phone: null, primaryEmail: null };
  }
  return {
    signedIn: true,
    phoneVerified: Boolean(u.phone_confirmed_at),
    emailVerified: Boolean(u.email_confirmed_at),
    phone: u.phone ?? null,
    primaryEmail: u.email ?? null,
  };
}

export async function isPhoneVerified(): Promise<boolean> {
  return (await getVerificationStatus()).phoneVerified;
}

export async function isEmailVerified(): Promise<boolean> {
  return (await getVerificationStatus()).emailVerified;
}
