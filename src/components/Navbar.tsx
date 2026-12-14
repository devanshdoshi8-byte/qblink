import { useEffect, useState } from "react";
import { Menu, Ticket, X, Shield } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Link, useLocation } from "react-router-dom";
import logo from "@/assets/qblink-logo.png";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { ACTIVE_TOKEN_EVENT, getLatestActiveToken, type StoredActiveToken } from "@/lib/activeTokenStorage";

const navLinks = [
  { label: "How It Works", href: "/#product" },
  { label: "Industries", href: "/industries" },
  { label: "Demos", href: "/#demo" },
  { label: "Pricing", href: "/#pricing" },
  { label: "Affiliate", href: "/affiliate" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/#contact" },
];

const Navbar = () => {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  const isHome = location.pathname === "/";
  const { isAdmin } = useIsAdmin();
  const [savedToken, setSavedToken] = useState<StoredActiveToken | null>(() => getLatestActiveToken());

  useEffect(() => {
    const sync = () => setSavedToken(getLatestActiveToken());
    sync();
    window.addEventListener(ACTIVE_TOKEN_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(ACTIVE_TOKEN_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [location.pathname]);

  const handleNavClick = (href: string) => {
    setOpen(false);
    if (href.startsWith("/#")) {
      if (isHome) {
        const el = document.querySelector(href.replace("/", ""));
        el?.scrollIntoView({ behavior: "smooth" });
      } else {
        window.location.href = href;
      }
    }
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-lg border-b border-border/50">
      <div className="section-container flex items-center justify-between h-16 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2">
          <img src={logo} alt="Qblink" className="h-9 w-9 rounded-lg object-contain" />
          <span className="text-xl font-bold text-foreground">Qblink</span>
        </Link>

        <div className="hidden md:flex items-center gap-4 lg:gap-7">
          {navLinks.map((l) =>
            l.href.startsWith("/") && !l.href.startsWith("/#") ? (
              <Link key={l.href} to={l.href} className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                {l.label}
              </Link>
            ) : (
              <a key={l.href} href={l.href} onClick={(e) => { if (isHome && l.href.startsWith("/#")) { e.preventDefault(); handleNavClick(l.href); } }} className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">
                {l.label}
              </a>
            )
          )}
          {isAdmin && (
            <Link to="/admin" className="flex items-center gap-1.5 text-sm font-semibold text-primary hover:opacity-80 transition-opacity">
              <Shield size={14} /> Admin
            </Link>
          )}
          {savedToken && (
            <Link
              to={`/join/${savedToken.queueId}`}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-full border border-primary/40 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors"
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>Token #{savedToken.tokenNumber}</span>
            </Link>
          )}
          <Link to="/auth" className="bg-primary text-primary-foreground px-5 py-2 rounded-full text-sm font-semibold hover:opacity-90 transition-opacity">
            Dashboard
          </Link>
        </div>

        <button
          className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-foreground hover:bg-muted/60"
          onClick={() => setOpen(!open)}
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="md:hidden bg-background border-b border-border"
          >
            <div className="px-4 py-4 flex flex-col gap-1">
              {navLinks.map((l) =>
                l.href.startsWith("/") && !l.href.startsWith("/#") ? (
                  <Link key={l.href} to={l.href} onClick={() => setOpen(false)} className="min-h-[44px] flex items-center text-sm font-medium text-muted-foreground hover:text-foreground">
                    {l.label}
                  </Link>
                ) : (
                  <a key={l.href} href={l.href} onClick={(e) => { if (isHome) { e.preventDefault(); handleNavClick(l.href); } else { setOpen(false); } }} className="min-h-[44px] flex items-center text-sm font-medium text-muted-foreground hover:text-foreground">
                    {l.label}
                  </a>
                )
              )}
              {isAdmin && (
                <Link to="/admin" onClick={() => setOpen(false)} className="min-h-[44px] flex items-center gap-1.5 text-sm font-semibold text-primary">
                  <Shield size={14} /> Admin
                </Link>
              )}
              {savedToken && (
                <Link
                  to={`/join/${savedToken.queueId}`}
                  onClick={() => setOpen(false)}
                  className="min-h-[44px] flex items-center gap-2 text-sm font-semibold text-primary"
                >
                  <Ticket size={16} />
                  <span>My Token #{savedToken.tokenNumber}</span>
                </Link>
              )}
              <Link to="/auth" onClick={() => setOpen(false)} className="mt-2 min-h-[44px] flex items-center justify-center bg-primary text-primary-foreground px-5 py-2.5 rounded-full text-sm font-semibold text-center">
                Dashboard
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
};

export default Navbar;
