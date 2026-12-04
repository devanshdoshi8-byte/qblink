import { useState, useRef, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Mail, Lock, Phone, AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react";
import logo from "@/assets/qblink-logo.png";
import SEO from "@/components/SEO";
import { CodeSlots } from "@/components/reactbits";

async function extractEdgeError(error: any, data: any, fallback: string): Promise<string> {
  if (data?.error) return String(data.error);
  try {
    const ctx = error?.context;
    if (ctx && typeof ctx.json === "function") {
      const body = await ctx.json();
      if (body?.error) return String(body.error);
    }
  } catch { /* ignore */ }
  return error?.message || fallback;
}

type Step = "email" | "otp" | "sent_link" | "recovery" | "done";

const ForgotPassword = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isRecovery = searchParams.get("recovery") === "1";
  const initialMode = searchParams.get("mode") === "email" || isRecovery ? "email" : "phone";
  const [mode, setMode] = useState<"phone" | "email">(initialMode);
  const [step, setStep] = useState<Step>(isRecovery ? "recovery" : "email");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState<string[]>(["", "", "", "", "", ""]);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (isRecovery && session)) {
        setMode("email");
        setStep("recovery");
      }
    });
    if (isRecovery) {
      supabase.auth.getSession().then(({ data: { session } }) => {
        if (session) {
          setMode("email");
          setStep("recovery");
        }
      });
    }
    return () => subscription.unsubscribe();
  }, [isRecovery]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const sendCode = async () => {
    setErrorMsg(null);
    if (mode === "phone") {
      setLoading(true);
      const { data, error } = await supabase.functions.invoke("reset-password-sms", {
        body: { action: "send", phone },
      });
      setLoading(false);
      if (error || !data?.success) {
        const msg = await extractEdgeError(error, data, "Failed to send SMS verification code.");
        setErrorMsg(msg);
        return;
      }
      setStep("otp");
      setResendIn(45);
      toast.success(data.message || "Verification code sent via SMS.");
      setTimeout(() => inputRefs.current[0]?.focus(), 50);
      return;
    }

    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setErrorMsg("Enter a valid email address.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(clean, {
      redirectTo: `${window.location.origin}/auth/forgot-password?mode=email&recovery=1`,
    });
    setLoading(false);
    if (error) {
      const raw = (error.message || "").toLowerCase();
      if (raw.includes("rate") || raw.includes("too many")) {
        setErrorMsg("Too many requests. Please wait before requesting another reset email.");
        return;
      }
      // Do not reveal whether an account exists for this email.
    }
    setStep("sent_link");
    setResendIn(60);
    toast.success("If an account exists for this email, we've sent a password reset link.");
  };

  const updateRecoveredPassword = async () => {
    setErrorMsg(null);
    if (newPassword.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Passwords don't match.");
      return;
    }
    setLoading(true);
    const { error: uErr } = await supabase.auth.updateUser({ password: newPassword });
    setLoading(false);
    if (uErr) {
      setErrorMsg(uErr.message || "Couldn't update your password. Your reset link may have expired.");
      return;
    }
    await supabase.auth.signOut();
    setStep("done");
    toast.success("Password updated. Please sign in.");
    setTimeout(() => navigate("/auth/signin"), 1800);
  };

  const handleOtpChange = (idx: number, val: string) => {
    const v = val.replace(/\D/g, "").slice(0, 1);
    if (errorMsg) setErrorMsg(null);
    const next = [...otp];
    next[idx] = v;
    setOtp(next);
    if (v && idx < 5) inputRefs.current[idx + 1]?.focus();
  };
  const handleOtpKey = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otp[idx] && idx > 0) inputRefs.current[idx - 1]?.focus();
  };

  const verifyAndReset = async () => {
    setErrorMsg(null);
    const token = otp.join("");
    if (token.length !== 6) { setErrorMsg(`Enter the 6-digit code from your ${mode === "phone" ? "SMS" : "email"}.`); return; }
    if (!newPassword) { setErrorMsg("Enter a new password."); return; }
    if (newPassword !== confirmPassword) { setErrorMsg("Passwords don't match."); return; }
    setLoading(true);

    if (mode === "phone") {
      if (newPassword.length < 6) {
        setLoading(false);
        setErrorMsg("Password must be at least 6 characters.");
        return;
      }
      const { data, error } = await supabase.functions.invoke("reset-password-sms", {
        body: {
          action: "verify_and_reset",
          phone,
          otp: token,
          newPassword,
        },
      });
      setLoading(false);
      if (error || !data?.success) {
        const msg = await extractEdgeError(error, data, "That code is invalid or expired. Try again.");
        setErrorMsg(msg);
        return;
      }
      await supabase.auth.signOut();
      setStep("done");
      toast.success("Password updated. Please sign in.");
      setTimeout(() => navigate("/auth/signin"), 1800);
      return;
    }

    const { error: vErr } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token,
      type: "email",
    });
    if (vErr) {
      setLoading(false);
      setErrorMsg("That code is invalid or expired. Try again.");
      return;
    }
    const { error: uErr } = await supabase.auth.updateUser({ password: newPassword });
    setLoading(false);
    if (uErr) {
      setErrorMsg("Couldn't update your password. Please try again.");
      return;
    }
    await supabase.auth.signOut();
    setStep("done");
    toast.success("Password updated. Please sign in.");
    setTimeout(() => navigate("/auth/signin"), 1800);
  };

  return (
    <div className="min-h-screen soft-bg flex items-center justify-center px-4 py-10">
      <SEO title="Reset password — Qblink" description="Reset your Qblink password with a 6-digit email code." path="/auth/forgot-password" />
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-6">
            <img src={logo} alt="Qblink" className="h-10 w-10 rounded-lg object-contain" />
            <span className="text-2xl font-bold text-foreground">Qblink</span>
          </Link>
          <h1 className="text-2xl font-bold text-foreground mb-2">
            {step === "email" && "Reset your password"}
            {step === "otp" && "Enter the code"}
            {step === "sent_link" && "Check your email"}
            {step === "recovery" && "Set new password"}
            {step === "done" && "All set"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {step === "email" && (mode === "phone" ? "We'll send a 6-digit SMS code to verify it's you." : "We'll email you a password reset link.")}
            {step === "otp" && (<>If an account exists for <span className="font-medium text-foreground">{mode === "phone" ? phone : email}</span>, a code is on its way.</>)}
            {step === "sent_link" && (<>If an account exists for <span className="font-medium text-foreground">{email}</span>, click the Reset password link in your inbox.</>)}
            {step === "recovery" && "Choose a new password for your Qblink account."}
            {step === "done" && "Your password has been updated."}
          </p>
        </div>

        <div className="bg-card rounded-2xl p-6 sm:p-8 card-shadow space-y-4">
          {step === "email" && (
            <>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-muted">
                <button
                  type="button"
                  onClick={() => { setMode("phone"); setErrorMsg(null); }}
                  className={`py-2 rounded-lg text-sm font-medium transition ${mode === "phone" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
                >
                  SMS
                </button>
                <button
                  type="button"
                  onClick={() => { setMode("email"); setErrorMsg(null); }}
                  className={`py-2 rounded-lg text-sm font-medium transition ${mode === "email" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}
                >
                  Email
                </button>
              </div>

              {mode === "phone" ? (
                <div>
                  <label className="text-sm font-medium text-foreground mb-1.5 block">Mobile number</label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input type="tel" inputMode="numeric" autoFocus value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/[^\d\s+-]/g, ""))} required placeholder="+91 98765 43210"
                      className="w-full min-h-[44px] pl-10 pr-4 py-3.5 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors" />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="text-sm font-medium text-foreground mb-1.5 block">Email</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input type="email" autoFocus value={email}
                      onChange={(e) => setEmail(e.target.value)} required
                      className="w-full min-h-[44px] pl-10 pr-4 py-3.5 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors" />
                  </div>
                </div>
              )}
              {errorMsg && <ErrorBox msg={errorMsg} />}
              <button onClick={sendCode} disabled={loading}
                className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl text-sm font-semibold hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50">
                {loading ? "Sending..." : mode === "phone" ? "Send code" : "Send reset link"}
              </button>
              <Link to="/auth/signin" className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                <ArrowLeft className="w-3.5 h-3.5" /> Back to sign in
              </Link>
            </>
          )}

          {step === "otp" && (
            <>
              <div>
                <label className="text-sm font-medium text-foreground mb-2 block">6-digit code</label>
                <CodeSlots
                  length={6}
                  value={otp.join("")}
                  status={errorMsg ? "error" : "idle"}
                  onChange={(code) => {
                    if (errorMsg) setErrorMsg(null);
                    setOtp(Array.from({ length: 6 }, (_, i) => code[i] || ""));
                  }}
                  slotSize={44}
                  gap={8}
                  radius={12}
                  autoFocus
                />
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">New password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input type="password" value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-4 py-3.5 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors" />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">Confirm password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input type="password" value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-4 py-3.5 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors" />
                </div>
              </div>
              {errorMsg && <ErrorBox msg={errorMsg} />}
              <button onClick={verifyAndReset} disabled={loading}
                className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl text-sm font-semibold hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50">
                {loading ? "Updating..." : "Update password"}
              </button>
              <div className="text-center text-sm text-muted-foreground">
                Didn't get a code?{" "}
                {resendIn > 0 ? (
                  <span className="text-muted-foreground">Resend in {resendIn}s</span>
                ) : (
                  <button onClick={sendCode} className="text-primary font-semibold hover:underline">Resend</button>
                )}
              </div>
              <button onClick={() => { setStep("email"); setOtp(["","","","","",""]); }}
                className="flex items-center justify-center gap-1.5 w-full text-sm text-muted-foreground hover:text-foreground">
                <ArrowLeft className="w-3.5 h-3.5" /> {mode === "phone" ? "Use a different number" : "Use a different email"}
              </button>
            </>
          )}

          {step === "sent_link" && (
            <div className="space-y-4 text-center py-2">
              <Mail className="w-12 h-12 text-primary mx-auto" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                Open the email from Qblink and click <span className="font-semibold text-foreground">Reset password</span>. You'll be brought right back here to enter your new password.
              </p>
              <div className="text-sm text-muted-foreground">
                Didn't get it?{" "}
                {resendIn > 0 ? (
                  <span>Resend in {resendIn}s</span>
                ) : (
                  <button type="button" onClick={sendCode} className="text-primary font-semibold hover:underline">Resend link</button>
                )}
              </div>
              <button type="button" onClick={() => setStep("email")}
                className="flex items-center justify-center gap-1.5 w-full text-sm text-muted-foreground hover:text-foreground">
                <ArrowLeft className="w-3.5 h-3.5" /> Use a different email
              </button>
            </div>
          )}

          {step === "recovery" && (
            <>
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">New password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input type="password" autoFocus value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)} placeholder="Minimum 6 characters"
                    className="w-full min-h-[44px] pl-10 pr-4 py-3.5 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors" />
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground mb-1.5 block">Confirm password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input type="password" value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Re-enter password"
                    className="w-full min-h-[44px] pl-10 pr-4 py-3.5 rounded-xl bg-background border border-border text-foreground text-base sm:text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-colors" />
                </div>
              </div>
              {errorMsg && <ErrorBox msg={errorMsg} />}
              <button type="button" onClick={updateRecoveredPassword} disabled={loading}
                className="w-full bg-primary text-primary-foreground py-3.5 rounded-xl text-sm font-semibold hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50">
                {loading ? "Updating..." : "Update password"}
              </button>
            </>
          )}

          {step === "done" && (
            <div className="text-center py-6">
              <CheckCircle2 className="w-14 h-14 text-primary mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">Redirecting you to sign in...</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const ErrorBox = ({ msg }: { msg: string }) => (
  <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 flex gap-2.5">
    <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
    <p className="text-sm text-destructive font-medium leading-snug">{msg}</p>
  </div>
);

export default ForgotPassword;