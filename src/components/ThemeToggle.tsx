import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";

type Props = {
  className?: string;
  size?: "sm" | "md";
  overStage?: boolean;
};

/**
 * Quick sun/moon theme toggle with explicit high-contrast surfaces
 * over both the dark hero stage and scrolled light/dark navbars.
 */
export const ThemeToggle = (_props: Props) => null;