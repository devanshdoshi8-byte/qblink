import { useEffect, useRef, type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export interface AsciiRippleProps extends HTMLAttributes<HTMLDivElement> {
  troughColor?: string;
  crestColor?: string;
  characters?: string;
  cellSize?: number;
  speed?: number;
  opacity?: number;
}

/**
 * Canvas-rendered ASCII ripple overlay designed to blend over dark/light
 * backgrounds. Safe in headless/jsdom environments where 2D canvas is unavailable.
 */
export function AsciiRipple({
  troughColor = "#2f00ff",
  crestColor = "#51c2c2",
  characters = " .:-=+*#%@",
  cellSize = 20,
  speed = 1,
  opacity = 0.24,
  className,
  ...rest
}: AsciiRippleProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      return;
    }
    if (!ctx) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      width = parent?.clientWidth || window.innerWidth;
      height = parent?.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const chars = characters.length > 0 ? characters : " .:-=+*#%@";
    const start = performance.now();

    const draw = (now: number) => {
      if (!ctx) return;
      const t = ((now - start) / 1000) * speed;
      ctx.clearRect(0, 0, width, height);
      ctx.font = `${Math.max(10, Math.floor(cellSize * 0.72))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const cols = Math.ceil(width / cellSize);
      const rows = Math.ceil(height / cellSize);
      const cx = width * 0.5;
      const cy = height * 0.45;

      for (let r = 0; r < rows; r++) {
        const y = r * cellSize + cellSize * 0.5;
        for (let c = 0; c < cols; c++) {
          const x = c * cellSize + cellSize * 0.5;
          const dist = Math.hypot(x - cx, y - cy);
          const wave = Math.sin(dist * 0.032 - t * 2.2) * 0.5 + 0.5;
          const idx = Math.min(chars.length - 1, Math.floor(wave * chars.length));
          const ch = chars[idx];
          if (ch === " ") continue;
          ctx.fillStyle = wave < 0.45 ? troughColor : crestColor;
          ctx.globalAlpha = opacity * (0.35 + wave * 0.65);
          ctx.fillText(ch, x, y);
        }
      }
      ctx.globalAlpha = 1;

      if (!reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      window.removeEventListener("resize", resize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [troughColor, crestColor, characters, cellSize, speed, opacity]);

  return (
    <div
      className={cn("relative w-full h-full overflow-hidden pointer-events-none", className)}
      {...rest}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}

export default AsciiRipple;
