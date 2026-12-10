import { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { Mail, Lock, Phone, AlertCircle, Eye, EyeOff, Loader2, ArrowRight, Building2, ShieldCheck, Users } from "lucide-react";
import logo from "@/assets/qblink-logo.png";
import SEO from "@/components/SEO";
import { COUNTRY_CODES, normalizePhone, phoneToEmail, isValidPhone } from "@/lib/phoneAuth";
import { resolveUserDashboard, setLastActiveMode } from "@/lib/auth/roles";
import { setPending } from "@/lib/auth/pendingAuth";
import {
  ensureRoleAndProfile,
  setChosenPortalRole,
  type PortalRole,
} from "@/lib/auth/authService";
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton";
import { getSavedCustomerDetails, saveCustomerDetails } from "@/lib/storage/cookieStorage";

const SignIn = () => {
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const { roles, loading: roleLoading } = useUserRole();
  const { isAdmin, loading: adminLoading } = useIsAdmin();

  const nextUrl = searchParams.get("next");
  const safeNext = nextUrl && nextUrl.startsWith("/") && !nextUrl.startsWith("//") ? nextUrl : null;
  const isChoosingRole = searchParams.get("choose") === "1";
  const rawRole = searchParams.get("role");
  const initialRole: "customer" | "business" | null =
    rawRole === "customer" || rawRole === "business" ? rawRole : null;
  const [selectedRole, setSelectedRole] = useState<"customer" | "business" | null>(initialRole);
  const [choosingBusy, setChoosingBusy] = useState<PortalRole | null>(null);
  const [pendingChooser, setPendingChooser] = useState(() => {
    try {
      return typeof localStorage !== "undefined" && localStorage.getItem("qblink:require_role_choice") === "1";
    } catch {
      return false;
    }
  });
  const signingInRef = useRef(false);

  useEffect(() => {
    if (rawRole === "customer" || rawRole === "business") {
      setSelectedRole(rawRole);
    }
  }, [rawRole]);

  const signupHref = safeNext
    ? `/auth/customer?next=${encodeURIComponent(safeNext)}`
    : selectedRole === "customer"
    ? "/auth/customer"
    : selectedRole === "business"
    ? "/auth/business"
    : "/auth";

  // Prefill phone and email from saved cookies so user never has to re-type
  useEffect(() => {
    try {
      const saved = getSavedCustomerDetails();
      if (saved.phone) setPhone(saved.phone);
      if (saved.email) setEmail(saved.email);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (!isChoosingRole && !user && !authLoading) {
      setChosenPortalRole(null);
    }
  }, [isChoosingRole, user, authLoading]);

  useEffect(() => {
    if (isChoosingRole || pendingChooser || signingInRef.current) return;
    if (user && !authLoading && !roleLoading && !adminLoading) {
      if (selectedRole === "customer") {
        setLastActiveMode("customer");
        const customerNext =
          safeNext && !safeNext.startsWith("/admin") && !safeNext.startsWith("/dashboard")
            ? safeNext
            : "/customer-dashboard";
        navigate(customerNext, { replace: true });
        return;
      }
      if (selectedRole === "business" && roles.includes("business")) {
        setLastActiveMode("business");
        const bizNext =
          safeNext && !safeNext.startsWith("/admin") && !safeNext.startsWith("/customer-dashboard")
            ? safeNext
            : "/dashboard";
        navigate(bizNext, { replace: true });
        return;
      }
      if (safeNext) {
        navigate(safeNext, { replace: true });
        return;
      }
      const target = resolveUserDashboard(roles, isAdmin);
      navigate(target, { replace: true });
    }
  }, [user, roles, authLoading, roleLoading, adminLoading, isAdmin, isChoosingRole, pendingChooser, navigate, safeNext, selectedRole]);

  const handleChooseRole = async (chosen: PortalRole) => {
    if (!user) return;
    setChoosingBusy(chosen);
    try {
      try {
        localStorage.removeItem("qblink:require_role_choice");
      } catch { /* ignore */ }
      if (chosen === "admin") {
        if (!isAdmin) {
          toast.error("Admin access is not available for this account.");
          return;
        }
        setChosenPortalRole("admin");
        setLastActiveMode("admin");
        navigate("/admin", { replace: true });
        return;
      }

      setChosenPortalRole(chosen);
      setLastActiveMode(chosen);
      await ensureRoleAndProfile(chosen);

      if (chosen === "customer") {
        const customerNext =
          safeNext && !safeNext.startsWith("/admin") && !safeNext.startsWith("/dashboard")
            ? safeNext
            : "/customer-dashboard";
        navigate(customerNext, { replace: true });
        return;
      }

      const { data: biz } = await supabase
        .from("businesses")
        .select("id")
        .eq("owner_id", user.id)
        .limit(1)
        .maybeSingle();

      if (biz?.id) {
        navigate("/dashboard", { replace: true });
      } else {
        navigate("/auth/business", { replace: true });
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

    try {
      const requireRoleChoice = (() => {
        try {
          return localStorage.getItem("qblink:require_role_choice") === "1";
        } catch {
          return false;
        }
      })();
      const shouldChoosePanel = requireRoleChoice || (!selectedRole && !safeNext);
      if (shouldChoosePanel) {
        setChosenPortalRole(null);
        signingInRef.current = true;
        setPendingChooser(true);
      }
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
        try {
          saveCustomerDetails({
            phone: mode === "phone" ? phone.trim() : undefined,
            email: mode === "email" ? email.trim() : undefined,
          });
        } catch { /* ignore */ }
        toast.success("Welcome back!");
        if (selectedRole && !shouldChoosePanel) {
          setLastActiveMode(selectedRole);
          // Keep loading while useEffect routes; safety fallback if routing lags
          setTimeout(() => {
            if (window.location.pathname.includes("/auth/signin")) {
              navigate(
                safeNext ||
                  (selectedRole === "customer"
                    ? "/customer-dashboard"
                    : resolveUserDashboard(roles, isAdmin))
              );
            }
          }, 2000);
        } else if (shouldChoosePanel) {
          setLoading(false);
          const params = new URLSearchParams({ choose: "1" });
          if (safeNext) params.set("next", safeNext);
          navigate(`/auth/signin?${params.toString()}`, { replace: true });
        }
      }
    } catch (err: any) {
      signingInRef.current = false;
      setPendingChooser(false);
      const msg = err?.message || "An unexpected error occurred. Please try again.";
      setErrorMsg(msg);
      toast.error(msg);
      setLoading(false);
    }
  };

  const showAdminOption = isAdmin;

  if (user && (isChoosingRole || pendingChooser)) {
    return (
      <div className="min-h-dvh soft-bg flex items-center justify-center px-4 py-10">
        <SEO
          title="Choose Account Type — Qblink"
          description="Choose whether to continue as a customer, business, or admin."
          path="/auth/signin"
        />
        <div className="w-full max-w-md">
          <div className="text-center mb-6">
            <Link to="/" className="inline-flex items-center justify-center gap-2 mb-5">
              <img src={logo} alt="Qblink" className="h-9 w-9 rounded-lg object-contain" />
              <span className="text-xl font-bold text-foreground">Qblink</span>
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

  if (authLoading || user) {
    return (
      <div className="min-h-screen soft-bg flex flex-col items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary mb-3" />
        <p className="text-sm text-muted-foreground">
          {user ? "Redirecting to your dashboard..." : "Loading..."}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.10),transparent_65%)] flex items-center justify-center px-4 py-10">
      <SEO title="Sign in — Qblink" description="Sign in to your QBlink account to manage live business queues, view AI Queue Health analytics, or track your active queue token." path="/auth/signin" />
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-6">
            <img src={logo} alt="Qblink" className="h-10 w-10 rounded-lg object-contain" />
            <span className="text-2xl font-bold text-foreground">Qblink</span>
          </Link>
          <h1 className="text-2xl font-bold text-foreground mb-2">Welcome back</h1>
          <p className="text-sm text-muted-foreground">
            Sign in to your {selectedRole === "customer" ? "customer" : selectedRole === "business" ? "business" : "customer or business"} Qblink account
          </p>
        </div>

        <form onSubmit={handleSubmit} className="bg-card border border-border rounded-2xl p-6 sm:p-8 card-shadow space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-muted/80 border border-border/60" role="group" aria-label="Account type">
            <button
              type="button"
              onClick={() => {
                setSelectedRole(selectedRole === "customer" ? null : "customer");
                setErrorMsg(null);
              }}
              className={`py-2 min-h-[38px] rounded-lg text-xs font-semibold transition ${
                selectedRole === "customer"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Customer
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedRole(selectedRole === "business" ? null : "business");
                setErrorMsg(null);
              }}
              className={`py-2 min-h-[38px] rounded-lg text-xs font-semibold transition ${
                selectedRole === "business"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Business
            </button>
          </div>

          <GoogleSignInButton
            disabled={loading}
            onBeforeOAuth={() => {
              setErrorMsg(null);
              if (safeNext) setPending("next", safeNext);
              if (selectedRole) setPending("role", selectedRole);
            }}
            onError={(msg) => setErrorMsg(msg)}
          />

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-border" />
            <span className="mx-3 shrink-0 text-xs uppercase tracking-wider text-muted-foreground">or</span>
            <div className="flex-grow border-t border-border" />
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-muted/80 border border-border/60">
            <button
              type="button"
              onClick={() => { setMode("phone"); setErrorMsg(null); }}
              className={`py-2 rounded-lg text-sm font-semibold transition ${mode === "phone" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => { setMode("email"); setErrorMsg(null); }}
              className={`py-2 rounded-lg text-sm font-semibold transition ${mode === "email" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              Email
            </button>
          </div>

          {mode === "phone" ? (
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">WhatsApp number</label>
              <div className="flex gap-2">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="px-2 py-3 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  {COUNTRY_CODES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.code}
                    </option>
                  ))}
                </select>
                <div className="relative flex-1 min-w-0">
                  <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/[^\d\s-]/g, ""))}
                    required
                    placeholder="98765 43210"
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label className="text-sm font-medium text-foreground mb-1.5 block">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="you@email.com"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-sm font-medium text-foreground mb-1.5 block">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                placeholder="••••••••"
                className="w-full pl-10 pr-12 py-3 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus:outline-none min-w-[40px] min-h-[40px] flex items-center justify-center rounded-md"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <div className="mt-2 text-right">
              <Link to={`/auth/forgot-password?mode=${mode}`} className="text-xs font-semibold text-primary hover:underline">
                Forgot password?
              </Link>
            </div>
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-xl border border-danger/30 bg-danger-soft p-3 flex gap-2.5">
              <AlertCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />
              <p className="text-sm text-danger font-medium leading-snug">{errorMsg}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl text-sm font-semibold shadow-sm hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50"
          >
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
