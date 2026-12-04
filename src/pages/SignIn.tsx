import { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { Mail, Lock, Phone, AlertCircle, Users, Building2, ShieldCheck, ArrowRight, Loader2 } from "lucide-react";
import GlideSelect from "@/components/reactbits/GlideSelect";
import { QBlinkWordmark } from "@/components/qb/QBlinkWordmark";
import SEO from "@/components/SEO";
import { COUNTRY_CODES, normalizePhone, phoneToEmail, isValidPhone } from "@/lib/phoneAuth";
import { GoogleButton, AuthDivider } from "@/components/auth/GooglePickerModal";
import {
  signInWithGoogleChooser,
  ensureRoleAndProfile,
  isAllowedGoogleAdminEmail,
  getChosenPortalRole,
  setChosenPortalRole,
  type PortalRole,
} from "@/lib/auth/authService";

const SignIn = () => {
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { role, loading: roleLoading } = useUserRole();
  const { isAdmin, loading: adminLoading } = useIsAdmin();

  const nextUrl = searchParams.get("next");
  const isChoosingRole = searchParams.get("choose") === "1";
  const roleParam = searchParams.get("role") === "business" ? "business" : "customer";
  const safeNext = nextUrl && nextUrl.startsWith("/") && !nextUrl.startsWith("//") ? nextUrl : null;
  const signupHref = safeNext ? `/auth/customer?next=${encodeURIComponent(safeNext)}` : roleParam === "business" ? "/auth/business" : "/auth";
  const [choosingBusy, setChoosingBusy] = useState<PortalRole | null>(null);
  const [pendingChooser, setPendingChooser] = useState(false);
  const signingInRef = useRef(false);

  useEffect(() => {
    if (!isChoosingRole && !user && !authLoading) {
      setChosenPortalRole(null);
    }
  }, [isChoosingRole, user, authLoading]);

  useEffect(() => {
    if (isChoosingRole || pendingChooser || signingInRef.current) return;
    if (user && !authLoading && !roleLoading && !adminLoading) {
      const chosen = getChosenPortalRole();
      if (chosen === "customer") {
        const customerNext =
          safeNext && !safeNext.startsWith("/admin") && !safeNext.startsWith("/dashboard")
            ? safeNext
            : "/customer-dashboard";
        navigate(customerNext);
        return;
      }
      if (chosen === "business") {
        navigate("/dashboard");
        return;
      }
      if (chosen === "admin" && isAdmin) {
        navigate(safeNext ?? "/admin");
        return;
      }
      if (safeNext) {
        navigate(safeNext);
        return;
      }
      if (isAdmin) {
        navigate("/admin");
        return;
      }
      if (role === "business") navigate("/dashboard");
      else if (role === "customer") navigate("/customer-dashboard");
      else {
        toast.error("No profile found for this account. Please sign up first.");
        navigate("/auth");
      }
    }
  }, [user, role, authLoading, roleLoading, adminLoading, isAdmin, isChoosingRole, pendingChooser, navigate, safeNext]);

  const handleGoogle = async () => {
    setGoogleBusy(true);
    setErrorMsg(null);
    try {
      await signInWithGoogleChooser(safeNext ?? undefined);
    } catch (err: any) {
      const msg = err?.message ?? "Couldn't sign in with Google";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleChooseRole = async (chosen: PortalRole) => {
    if (!user) return;
    setChoosingBusy(chosen);
    try {
      if (chosen === "admin") {
        if (!isAllowedGoogleAdminEmail(user.email)) {
          toast.error("Admin access is not available for this account.");
          return;
        }
        setChosenPortalRole("admin");
        navigate("/admin");
        return;
      }

      setChosenPortalRole(chosen);
      await ensureRoleAndProfile(chosen);

      if (chosen === "customer") {
        const customerNext =
          safeNext && !safeNext.startsWith("/admin") && !safeNext.startsWith("/dashboard")
            ? safeNext
            : "/customer-dashboard";
        navigate(customerNext);
        return;
      }

      const { data: biz } = await supabase
        .from("businesses")
        .select("id")
        .eq("owner_id", user.id)
        .limit(1)
        .maybeSingle();

      if (biz?.id) {
        navigate("/dashboard");
      } else {
        navigate("/auth/business");
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not continue with that role.");
    } finally {
      setChoosingBusy(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    let loginEmail = email.trim();
    if (mode === "phone") {
      if (!isValidPhone(phone)) {
        setErrorMsg("Enter a valid WhatsApp number (at least 7 digits).");
        setLoading(false);
        return;
      }
      loginEmail = phoneToEmail(normalizePhone(countryCode, phone));
    }
    if (!password) {
      setErrorMsg("Please enter your password.");
      setLoading(false);
      return;
    }
    setChosenPortalRole(null);
    signingInRef.current = true;
    setPendingChooser(true);
    const { error } = await supabase.auth.signInWithPassword({ email: loginEmail, password });
    if (error) {
      signingInRef.current = false;
      setPendingChooser(false);
      const raw = (error.message || "").toLowerCase();
      let msg = mode === "phone"
        ? "We couldn't sign you in. Check your number and password."
        : "We couldn't sign you in. Check your email and password.";
      if (raw.includes("invalid login")) {
        msg = mode === "phone"
          ? "That number and password don't match. Try again or create an account."
          : "That email and password don't match. Try again or reset your password.";
      } else if (raw.includes("email not confirmed") || raw.includes("not confirmed")) {
        msg = "Please verify your account first, then sign in.";
      } else if (raw.includes("rate") || raw.includes("too many")) {
        msg = "Too many attempts. Please wait a moment and try again.";
      } else if (raw.includes("network") || raw.includes("fetch")) {
        msg = "Network issue. Check your connection and try again.";
      }
      setErrorMsg(msg);
      toast.error(msg);
      setLoading(false);
    } else {
      toast.success("Welcome back!");
      setLoading(false);
      const params = new URLSearchParams({ choose: "1" });
      if (safeNext) params.set("next", safeNext);
      navigate(`/auth/signin?${params.toString()}`, { replace: true });
    }
  };

  const showAdminOption = isAllowedGoogleAdminEmail(user?.email);

  if ((isChoosingRole || pendingChooser) && authLoading) {
    return (
      <div className="min-h-dvh soft-bg flex flex-col items-center justify-center gap-3 px-4">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Completing sign-in…</p>
      </div>
    );
  }

  if (user && (isChoosingRole || pendingChooser)) {
    return (
      <div className="min-h-dvh soft-bg flex items-center justify-center px-4 py-10">
        <SEO title="Choose Account Type — Qblink" description="Choose whether to continue as a customer, business, or admin." path="/auth/signin" />
        <div className="w-full max-w-md">
          <div className="text-center mb-6">
            <Link to="/" className="inline-flex items-center mb-5" aria-label="QBlink home">
              <QBlinkWordmark iconClassName="h-10 w-10" textClassName="text-2xl text-foreground" />
            </Link>
            <h1 className="text-2xl font-bold text-foreground mb-1.5">Continue as</h1>
            <p className="text-sm text-muted-foreground break-all">
              Signed in as <span className="font-semibold text-foreground">{user.email}</span>
            </p>
          </div>

          <div className="bg-card rounded-2xl p-5 sm:p-6 card-shadow space-y-3 border border-border">
            <button
              type="button"
              disabled={choosingBusy !== null}
              onClick={() => handleChooseRole("customer")}
              className="w-full min-h-[56px] flex items-center gap-3.5 rounded-xl border border-border bg-background hover:border-primary/50 hover:bg-primary/5 px-4 py-3 text-left transition-all disabled:opacity-60"
            >
              <span className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                {choosingBusy === "customer" ? <Loader2 className="w-5 h-5 animate-spin" /> : <Users className="w-5 h-5" />}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-foreground">Customer</span>
                <span className="block text-xs text-muted-foreground">Join queues and track your live token</span>
              </span>
              <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </button>

            <button
              type="button"
              disabled={choosingBusy !== null}
              onClick={() => handleChooseRole("business")}
              className="w-full min-h-[56px] flex items-center gap-3.5 rounded-xl border border-border bg-background hover:border-info/50 hover:bg-info-soft/40 px-4 py-3 text-left transition-all disabled:opacity-60"
            >
              <span className="w-10 h-10 rounded-xl bg-info-soft text-info flex items-center justify-center shrink-0">
                {choosingBusy === "business" ? <Loader2 className="w-5 h-5 animate-spin" /> : <Building2 className="w-5 h-5" />}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-foreground">Business</span>
                <span className="block text-xs text-muted-foreground">Manage your live queues & counter</span>
              </span>
              <ArrowRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </button>

            {showAdminOption && (
              <button
                type="button"
                disabled={choosingBusy !== null}
                onClick={() => handleChooseRole("admin")}
                className="w-full min-h-[56px] flex items-center gap-3.5 rounded-xl border border-primary/30 bg-primary/5 hover:border-primary/60 hover:bg-primary/10 px-4 py-3 text-left transition-all disabled:opacity-60"
              >
                <span className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                  {choosingBusy === "admin" ? <Loader2 className="w-5 h-5 animate-spin" /> : <ShieldCheck className="w-5 h-5" />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-foreground">Admin</span>
                  <span className="block text-xs text-muted-foreground">Platform overview, businesses & queues</span>
                </span>
                <ArrowRight className="w-4 h-4 text-primary shrink-0" />
              </button>
            )}

            <button
              type="button"
              disabled={choosingBusy !== null}
              onClick={async () => {
                signingInRef.current = false;
                setPendingChooser(false);
                setChosenPortalRole(null);
                await supabase.auth.signOut();
                navigate("/auth/signin");
              }}
              className="w-full min-h-[44px] pt-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors text-center"
            >
              Use a different account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen soft-bg flex items-center justify-center px-4 py-10">
      <SEO title="Sign in — Qblink" description="Sign in to your Qblink account to manage queues or track your spot." path="/auth/signin" />
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center mb-6" aria-label="QBlink home">
            <QBlinkWordmark iconClassName="h-10 w-10" textClassName="text-2xl text-foreground" />
          </Link>
          <h1 className="text-2xl font-bold text-foreground mb-2">Welcome back</h1>
          <p className="text-sm text-muted-foreground">Sign in to your Qblink account</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-card rounded-2xl p-6 sm:p-8 card-shadow space-y-4">
          <GoogleButton onClick={handleGoogle} loading={googleBusy} />
          <p className="text-xs text-center text-muted-foreground -mt-1">
            <span className="font-semibold text-primary">Recommended</span> · One tap. No password.
          </p>
          <AuthDivider />

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-muted">
            <button type="button" onClick={() => setMode("phone")}
              className={`py-2 rounded-lg text-sm font-medium transition ${mode === "phone" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>
              WhatsApp
            </button>
            <button type="button" onClick={() => setMode("email")}
              className={`py-2 rounded-lg text-sm font-medium transition ${mode === "email" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}>
              Email
            </button>
          </div>

          {mode === "phone" ? (
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">WhatsApp number</label>
              <div className="flex gap-2">
                <GlideSelect
                  value={countryCode}
                  onChange={setCountryCode}
                  ariaLabel="Country code"
                  menuWidth={128}
                  options={COUNTRY_CODES.map((c) => ({
                    value: c.code,
                    label: `${c.flag} ${c.code}`,
                  }))}
                  className="w-28 shrink-0"
                />
                <div className="relative flex-1">
                  <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input type="tel" inputMode="numeric" value={phone}
                    onChange={e => setPhone(e.target.value.replace(/[^\d\s-]/g, ""))}
                    required placeholder="98765 43210"
                    className="w-full min-h-[44px] pl-10 pr-4 py-3.5 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors" />
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com"
                  className="w-full min-h-[44px] pl-10 pr-4 py-3.5 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors" />
              </div>
            </div>
          )}

          <div>
            <label className="text-sm font-medium text-foreground mb-1.5 block">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="••••••••"
                className="w-full min-h-[44px] pl-10 pr-4 py-3.5 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors" />
            </div>
            {mode === "email" && (
              <div className="mt-2 text-right">
                <Link to="/auth/forgot-password" className="text-xs font-semibold text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
            )}
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 flex gap-2.5">
              <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-destructive font-medium leading-snug">{errorMsg}</p>
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  <Link to={signupHref} className="text-primary font-semibold hover:underline">Create account</Link>
                  {mode === "email" && (
                    <Link to="/auth/forgot-password" className="text-primary font-semibold hover:underline">Reset password</Link>
                  )}
                  <button type="button" onClick={() => { setErrorMsg(null); setPassword(""); }} className="text-muted-foreground hover:text-foreground">Try again</button>
                </div>
              </div>
            </div>
          )}

          <button type="submit" disabled={loading}
            className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl text-sm font-semibold hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50">
            {loading ? "Signing in..." : "Sign In"}
          </button>

          <p className="text-center text-sm text-muted-foreground">
            Don't have an account?{" "}
            <Link to={signupHref} className="text-primary font-semibold hover:underline">Sign Up</Link>
          </p>
        </form>
      </div>
    </div>
  );
};

export default SignIn;
