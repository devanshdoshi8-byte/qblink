import { ReactNode } from "react";
import { useIsMobile } from "@/hooks/use-mobile";

export type LayoutMode = "mobile" | "desktop";

export function useLayoutMode(): LayoutMode {
  return useIsMobile() ? "mobile" : "desktop";
}

interface ResponsiveLayoutProps {
  mobile: ReactNode;
  desktop: ReactNode;
}

/**
 * Renders two distinct, dedicated layouts for mobile (< 768px) and desktop (>= 768px)
 * rather than mounting both in the DOM.
 */
export function ResponsiveLayout({ mobile, desktop }: ResponsiveLayoutProps) {
  const mode = useLayoutMode();
  return <>{mode === "mobile" ? mobile : desktop}</>;
}
