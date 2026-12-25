import { Component, type ErrorInfo, type ReactNode } from "react";
import { clearAppCachesAndReload } from "@/lib/pwa/registerServiceWorker";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

const CHUNK_ERROR_RE =
  /ChunkLoadError|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/i;

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorMessage: "" };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error?.message ? String(error.message).slice(0, 240) : "",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Qblink ErrorBoundary caught:", error, info.componentStack);
    const msg = String(error?.message ?? error ?? "");
    if (CHUNK_ERROR_RE.test(msg)) {
      try {
        const key = "qblink.ebAutoRecovered";
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, "1");
          void clearAppCachesAndReload();
        }
      } catch {
        /* ignore */
      }
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-4">
          <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 text-center space-y-4">
            <h1 className="text-xl font-bold">Something went wrong</h1>
            <p className="text-sm text-muted-foreground">
              An unexpected error occurred. Reloading clears cached app files and usually fixes it right away.
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono text-muted-foreground/80 bg-muted/50 rounded-lg px-3 py-2 break-words">
                {this.state.errorMessage}
              </p>
            )}
            <div className="flex items-center justify-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => void clearAppCachesAndReload()}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90"
              >
                Clear Cache &amp; Reload
              </button>
              <a
                href="/"
                className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-xl border border-border bg-background text-foreground text-sm font-semibold hover:bg-muted"
              >
                Go Home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
