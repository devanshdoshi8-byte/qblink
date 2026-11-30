import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Menu, Play, Activity, Tv, Layers, DollarSign, X, ArrowRight } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useOptionalTheme } from "@/hooks/useTheme";
import PillNav from "@/components/reactbits/PillNav";
import GlassSurface from "@/components/reactbits/GlassSurface";
import { QBlinkWordmark } from "@/components/qb/QBlinkWordmark";
import { motion, AnimatePresence } from "framer-motion";

const demoLinks = [
  {
    title: "Dual-Device Pitch Simulator",
    href: "/pitch",
    desc: "Interactive live sync between phone pass & staff terminal",
    icon: Play,
    badge: "Stage Ready",
    badgeColor: "bg-success-soft text-success border-success/30",
  },
  {
    title: "Chaos to Clarity Story",
    href: "/chaos-to-clarity",
    desc: "10-second visual before & after walk-in transformation",
    icon: Activity,
    badge: "10s Pitch",
    badgeColor: "bg-warning-soft text-warning border-warning/30",
  },
  {
    title: "4-Industry Spatial Morphing",
    href: "/industries",
    desc: "Clinic, Restaurant, Salon & Civic preset simulator",
    icon: Layers,
    badge: "Multi-Industry",
    badgeColor: "bg-info-soft text-info border-info/30",
  },
  {
    title: "Illustrative ROI Calculator",
    href: "/roi",
    desc: "Interactive footfall recovery & economic model",
    icon: DollarSign,
    badge: "Business Model",
    badgeColor: "bg-primary/10 text-primary border-primary/25",
  },
  {
    title: "Scan & Go Public TV Display",
    href: "/display/demo",
    desc: "Full-screen kiosk mode with voice announcer & live QR",
    icon: Tv,
    badge: "Kiosk Mode",
    badgeColor: "bg-primary/10 text-primary border-primary/25",
  },
];

const links = [
  { label: "Product", href: "#product" },
  { label: "Pricing", href: "#pricing" },
  { label: "FAQ", href: "#faq" },
  { label: "Demo Videos", href: "#demo" },
];

/**
 * Horizontal product navigation for the marketing surface.
 * Transparent over the hero stage, glass once scrolled.
 */
export const TopNav = () => {
  const themeCtx = useOptionalTheme();
  const isDarkTheme = themeCtx ? themeCtx.theme === "dark" : true;
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [demosOpen, setDemosOpen] = useState(false);
  const [activeHref, setActiveHref] = useState("#product");
  const dropdownRef = useRef<HTMLDivElement>(null);

  const pillTheme: "dark" | "light" = scrolled && !isDarkTheme ? "light" : "dark";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDemosOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-colors duration-300 ${
          scrolled ? "bg-background/95 border-b border-border shadow-sm" : "bg-transparent"
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 sm:h-[4.5rem] flex items-center gap-3 sm:gap-6">
          <Link to="/" className="flex items-center shrink-0 min-h-[44px]" aria-label="QBlink home">
            <QBlinkWordmark textClassName={`text-lg sm:text-xl ${scrolled ? "text-foreground" : "stage-text"}`} />
          </Link>

          <div className="hidden md:flex items-center gap-4 text-sm">
            {/* Interactive Demos Dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDemosOpen(!demosOpen)}
                className={`inline-flex items-center gap-1.5 font-medium px-2.5 py-1.5 rounded-md transition-colors ${
                  demosOpen
                    ? "text-primary bg-primary/10"
                    : scrolled
                    ? "text-foreground hover:text-primary"
                    : "stage-muted hover:text-[hsl(var(--brand-cream))]"
                }`}
                aria-expanded={demosOpen}
              >
                <span>Live Demos</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${demosOpen ? "rotate-180" : ""}`} />
              </button>

              <AnimatePresence>
                {demosOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className="absolute left-0 mt-2 w-[min(24rem,calc(100vw-2rem))] rounded-2xl bg-slate-950/95 backdrop-blur-xl border border-slate-800 p-2.5 shadow-2xl z-50"
                  >
                    <div className="px-3 py-2 border-b border-slate-800 mb-1 flex items-center justify-between">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold">
                        Interactive Pitch & Product Demos
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-mono">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        Live
                      </span>
                    </div>

                    <div className="space-y-1">
                      {demoLinks.map((demo) => {
                        const Icon = demo.icon;
                        return (
                          <Link
                            key={demo.href}
                            to={demo.href}
                            onClick={() => setDemosOpen(false)}
                            className="group flex items-start gap-3 p-2.5 rounded-xl hover:bg-slate-900/90 transition-colors"
                          >
                            <div className="p-2 rounded-lg bg-primary/15 text-primary shrink-0 group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-1 mb-0.5">
                                <span className="text-xs font-semibold text-slate-100 group-hover:text-primary transition-colors truncate">
                                  {demo.title}
                                </span>
                                <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full border ${demo.badgeColor}`}>
                                  {demo.badge}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 line-clamp-1 leading-snug">
                                {demo.desc}
                              </p>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <GlassSurface
              width="auto"
              height="auto"
              borderRadius={999}
              backgroundOpacity={0}
              opacity={1}
              blur={14}
              displace={0.3}
              distortionScale={-120}
              className="p-0.5 !border-white/20 !shadow-none"
            >
              <PillNav
                items={links}
                activeHref={activeHref}
                onItemClick={(item) => {
                  if (item.href) setActiveHref(item.href);
                }}
                theme={pillTheme}
                size="sm"
                surface="glass"
                itemStyle="plain"
                hoverEffect="fill"
                indicator="dot"
                collapse="never"
                highlightColor={pillTheme === "light" ? "#10637f" : "#51c2c2"}
                highlightTextColor={pillTheme === "light" ? "#ffffff" : "#0e1e34"}
                barColor="transparent"
                textColor={pillTheme === "light" ? "#0e1e34" : "#f4f2eb"}
                ariaLabel="Primary"
              />
            </GlassSurface>
          </div>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:block">
              <ThemeToggle overStage={!scrolled} />
            </div>
            <Link
              to="/pitch"
              className={`hidden sm:inline-flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-lg border transition-all ${
                scrolled
                  ? "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20"
                  : "border-primary/40 bg-primary/20 text-[hsl(var(--brand-cream))] hover:bg-primary/30"
              }`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-success" />
              <span>Pitch Demo</span>
            </Link>
            <Link
              to="/auth/signin"
              className={`hidden sm:inline-block text-sm px-3 py-2 rounded-lg transition-colors ${
                scrolled ? "text-foreground hover:bg-muted" : "stage-text hover:bg-[hsl(var(--brand-cream)/0.1)]"
              }`}
            >
              Sign in
            </Link>
            <Link
              to="/auth"
              className="hidden sm:inline-flex items-center text-sm font-medium px-4 py-2.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              Start free
            </Link>
            <Link
              to="/join"
              className="sm:hidden inline-flex items-center text-xs font-semibold px-3.5 py-2 min-h-[44px] rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity"
            >
              Join queue
            </Link>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              className={`md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-lg ${scrolled ? "text-foreground" : "stage-text"}`}
            >
              {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        <div
          className={`md:hidden overflow-hidden transition-all duration-300 ease-out ${
            open ? "max-h-[85vh] overflow-y-auto" : "max-h-0"
          }`}
        >
          <div className="bg-background border-b border-border px-5 pb-6 pt-2 space-y-4">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-semibold mb-2">
                Interactive Demos
              </p>
              <div className="grid grid-cols-1 gap-1.5">
                {demoLinks.map((d) => (
                  <Link
                    key={d.href}
                    to={d.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between min-h-[44px] p-2.5 rounded-xl bg-card border border-border/70 text-xs font-medium text-foreground hover:bg-muted"
                  >
                    <span className="font-semibold">{d.title}</span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full border ${d.badgeColor}`}>
                      {d.badge}
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-semibold mb-2">
                Explore
              </p>
              <div className="space-y-1">
                {links.map((l) => (
                  <a
                    key={l.href}
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center min-h-[44px] py-2 text-sm text-foreground hover:text-primary transition-colors"
                  >
                    {l.label}
                  </a>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-border">
              <div className="flex items-center gap-2.5">
                <ThemeToggle />
                <span className="text-xs font-medium text-muted-foreground">Appearance</span>
              </div>
              <Link to="/auth/signin" onClick={() => setOpen(false)} className="inline-flex items-center min-h-[44px] px-2 text-sm font-medium text-foreground">
                Sign in
              </Link>
            </div>
          </div>
        </div>
      </header>

      {/* Sticky Mobile Action Bar on Home */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-background/95 backdrop-blur-lg border-t border-border flex items-center gap-2.5">
        <Link
          to="/pitch"
          className="flex-1 min-h-[44px] px-3 rounded-xl border border-primary/30 bg-primary/10 text-primary font-semibold text-xs text-center flex items-center justify-center gap-1.5 shadow-sm"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-success" />
          <span>Try Pitch Demo</span>
        </Link>
        <Link
          to="/auth/signin?role=business"
          className="flex-1 min-h-[44px] px-3 rounded-xl bg-primary text-primary-foreground font-semibold text-xs text-center flex items-center justify-center gap-1 shadow-sm"
        >
          <span>Start Free</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </>
  );
};
