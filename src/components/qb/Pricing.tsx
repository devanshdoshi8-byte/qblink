import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { useOptionalTheme } from "@/hooks/useTheme";
import BorderGlow from "@/components/reactbits/BorderGlow";

export interface PlanDef {
  id: "free_trial" | "self_sustainable";
  name: string;
  tag?: string;
  price: string;
  cadence: string;
  line: string;
  features: string[];
  cta: string;
  to: string;
  featured?: boolean;
}

export const PLANS: PlanDef[] = [
  {
    id: "free_trial",
    name: "1-Month Free Trial",
    price: "₹0",
    cadence: "first 30 days",
    line: "Try Qblink free for 1 full month on your counter — no hardware, no setup fee.",
    features: [
      "Full access for 1 month",
      "QR + link join",
      "Live position for customers",
      "Public display screen",
      "Daily operational summary",
    ],
    cta: "Start free trial",
    to: "/auth",
  },
  {
    id: "self_sustainable",
    name: "Full Access",
    tag: "Self-Sustainable",
    price: "₹799",
    cadence: "per month",
    line: "One simple plan after your 1-month free trial — all features included at a self-sustainable price.",
    features: [
      "Unlimited queues & counters",
      "Unlimited customers",
      "No-show & arrival window control",
      "Full analytics + public display screen",
      "Restaurant seating & party routing",
      "AI recommendations & priority support",
    ],
    cta: "Get started",
    to: "/auth",
    featured: true,
  },
];

export const Pricing = () => {
  const themeCtx = useOptionalTheme();
  const isDark = themeCtx?.theme === "dark";

  const renderCardBody = (p: PlanDef) => {
    const featuredDark = p.featured && isDark;
    const featuredLight = p.featured && !isDark;
    const headingClass = featuredLight
      ? "text-[#0e1e34]"
      : featuredDark
      ? "text-white"
      : "text-foreground";
    const mutedClass = featuredLight
      ? "text-[#2c4459]"
      : featuredDark
      ? "text-slate-200"
      : "text-muted-foreground";
    const featureClass = featuredLight
      ? "text-[#0e1e34]"
      : featuredDark
      ? "text-slate-50"
      : "text-foreground/90";

    return (
      <>
        {(p.tag || p.featured) && (
          <div className="mb-3">
            <span className="inline-block rounded-full bg-[#10637f] text-white text-[11px] font-semibold tracking-[0.16em] uppercase px-3 py-1">
              {p.tag || "Self-Sustainable"}
            </span>
          </div>
        )}
        <h3 className={`font-display text-xl ${headingClass}`}>{p.name}</h3>
        <div className="mt-3 flex items-baseline gap-1.5">
          <span className={`font-display text-4xl ${headingClass}`}>{p.price}</span>
          <span className={`text-xs ${mutedClass}`}>{p.cadence}</span>
        </div>
        <p className={`mt-3 text-sm leading-relaxed min-h-[2.5rem] ${mutedClass}`}>{p.line}</p>

        <ul className="mt-6 space-y-3 flex-1">
          {p.features.map((f) => (
            <li key={f} className={`flex items-start gap-2.5 text-sm ${featureClass}`}>
              <Check
                className={`w-4 h-4 shrink-0 mt-0.5 ${featuredDark ? "text-[#51c2c2]" : "text-primary"}`}
                aria-hidden
              />
              <span>{f}</span>
            </li>
          ))}
        </ul>

        <div className="border-t border-border mt-6" />
        <Link
          to={p.to}
          className={`mt-6 sm:mt-7 inline-flex items-center justify-center min-h-[44px] rounded-xl px-4 py-3 text-sm font-medium transition-opacity ${
            p.featured
              ? "bg-primary text-primary-foreground hover:opacity-90"
              : "border border-border text-foreground hover:bg-muted"
          }`}
        >
          {p.cta}
        </Link>
      </>
    );
  };

  return (
  <section id="pricing" className="relative py-12 sm:py-24 bg-background/85">
    <div className="max-w-7xl mx-auto px-4 sm:px-8">
      <div className="max-w-2xl">
        <div className="font-mono-caps text-primary mb-3 sm:mb-4">Pricing</div>
        <h2 className="font-display text-3xl sm:text-5xl text-foreground leading-[1.02]">
          Priced against the hour it gives back.
        </h2>
        <p className="mt-4 sm:mt-5 text-sm sm:text-base text-muted-foreground">
          Start free on a single counter. Move up only when the flow you're managing is worth it.
          No hardware, no setup fee, cancel any time.
        </p>
      </div>

      <div className="mt-8 sm:mt-14 grid gap-5 md:grid-cols-2 max-w-4xl items-stretch">
        {PLANS.map((p) => (
          <div key={p.id} className="relative h-full">
            <BorderGlow
              edgeSensitivity={30}
              glowColor={isDark ? "180 48 54" : "195 78 28"}
              backgroundColor={
                p.featured
                  ? isDark
                    ? "#0b192c"
                    : "#eef7f8"
                  : isDark
                  ? "#122136"
                  : "#ffffff"
              }
              surfaceTheme={isDark ? "dark" : "light"}
              borderRadius={16}
              glowRadius={36}
              glowIntensity={p.featured ? 0.95 : 0.75}
              coneSpread={25}
              animated={false}
              colors={isDark ? ["#51c2c2", "#10637f", "#f4f2eb"] : ["#10637f", "#51c2c2", "#0e1e34"]}
              fillOpacity={0.28}
              className="h-full"
            >
              <div className="relative p-6 flex flex-col h-full">
                {renderCardBody(p)}
              </div>
            </BorderGlow>
          </div>
        ))}
      </div>

      <p className="mt-8 text-xs text-muted-foreground">
        Prices shown in INR, billed monthly. Taxes handled at checkout.
      </p>
    </div>
  </section>
  );
};
