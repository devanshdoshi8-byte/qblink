import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Ticket } from "lucide-react";
import {
  ACTIVE_TOKEN_EVENT,
  getLatestActiveToken,
  type StoredActiveToken,
} from "@/lib/activeTokenStorage";

export default function ActiveTokenBanner() {
  const { pathname } = useLocation();
  const [token, setToken] = useState<StoredActiveToken | null>(() => getLatestActiveToken());

  useEffect(() => {
    const sync = () => setToken(getLatestActiveToken());
    sync();
    window.addEventListener(ACTIVE_TOKEN_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(ACTIVE_TOKEN_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [pathname]);

  if (!token) return null;

  const hidden =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/customer-dashboard") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/display") ||
    pathname.startsWith("/auth") ||
    pathname === `/join/${token.queueId}` ||
    (token.activeQueueId ? pathname === `/join/${token.activeQueueId}` : false);

  if (hidden) return null;

  return (
    <div
      className="fixed right-4 left-4 sm:left-auto z-40 flex justify-center sm:justify-end pointer-events-none"
      style={{ bottom: "max(1rem, env(safe-area-inset-bottom))" }}
    >
      <Link
        to={`/join/${token.queueId}`}
        className="pointer-events-auto inline-flex items-center gap-3 rounded-2xl border border-primary/30 bg-card/95 backdrop-blur-md px-4 py-2.5 shadow-lg hover:border-primary/60 transition-all max-w-full"
      >
        <span className="w-8 h-8 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0">
          <Ticket className="w-4 h-4" />
        </span>
        <span className="min-w-0 text-left">
          <span className="block text-[11px] font-semibold uppercase tracking-wider text-primary">
            Token #{token.tokenNumber} in line
          </span>
          <span className="block text-xs font-medium text-foreground truncate max-w-[180px] sm:max-w-[220px]">
            {token.queueName}
          </span>
        </span>
        <span className="inline-flex items-center gap-1 rounded-xl bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary shrink-0">
          <span>View</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </Link>
    </div>
  );
}
