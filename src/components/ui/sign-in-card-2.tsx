import React, { useState } from "react";
import { motion, useMotionValue, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";

interface SignInCardShellProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * 3D-tilt interactive card shell with traveling coastal-teal border beams,
 * themed to Qblink's light & dark semantic tokens.
 */
export function SignInCardShell({ children, className }: SignInCardShellProps) {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useTransform(mouseY, [-300, 300], [6, -6]);
  const rotateY = useTransform(mouseX, [-300, 300], [-6, 6]);
  const [hovered, setHovered] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left - rect.width / 2);
    mouseY.set(e.clientY - rect.top - rect.height / 2);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
    setHovered(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="w-full relative z-10"
      style={{ perspective: 1400 }}
    >
      <motion.div
        className="relative"
        style={{ rotateX, rotateY }}
        onMouseMove={handleMouseMove}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={handleMouseLeave}
      >
        <div className="relative group">
          {/* Traveling coastal-teal border light beams */}
          <div className="pointer-events-none absolute -inset-[1px] rounded-2xl overflow-hidden">
            <motion.div
              className="absolute top-0 left-0 h-[2px] w-1/2 bg-gradient-to-r from-transparent via-primary to-transparent"
              animate={{
                left: ["-50%", "100%"],
                opacity: hovered ? [0.4, 0.9, 0.4] : [0.2, 0.55, 0.2],
              }}
              transition={{
                left: { duration: 2.8, ease: "easeInOut", repeat: Infinity, repeatDelay: 1 },
                opacity: { duration: 1.4, repeat: Infinity, repeatType: "mirror" },
              }}
            />
            <motion.div
              className="absolute top-0 right-0 h-1/2 w-[2px] bg-gradient-to-b from-transparent via-primary to-transparent"
              animate={{
                top: ["-50%", "100%"],
                opacity: hovered ? [0.4, 0.9, 0.4] : [0.2, 0.55, 0.2],
              }}
              transition={{
                top: { duration: 2.8, ease: "easeInOut", repeat: Infinity, repeatDelay: 1, delay: 0.7 },
                opacity: { duration: 1.4, repeat: Infinity, repeatType: "mirror", delay: 0.7 },
              }}
            />
            <motion.div
              className="absolute bottom-0 right-0 h-[2px] w-1/2 bg-gradient-to-r from-transparent via-primary to-transparent"
              animate={{
                right: ["-50%", "100%"],
                opacity: hovered ? [0.4, 0.9, 0.4] : [0.2, 0.55, 0.2],
              }}
              transition={{
                right: { duration: 2.8, ease: "easeInOut", repeat: Infinity, repeatDelay: 1, delay: 1.4 },
                opacity: { duration: 1.4, repeat: Infinity, repeatType: "mirror", delay: 1.4 },
              }}
            />
            <motion.div
              className="absolute bottom-0 left-0 h-1/2 w-[2px] bg-gradient-to-b from-transparent via-primary to-transparent"
              animate={{
                bottom: ["-50%", "100%"],
                opacity: hovered ? [0.4, 0.9, 0.4] : [0.2, 0.55, 0.2],
              }}
              transition={{
                bottom: { duration: 2.8, ease: "easeInOut", repeat: Infinity, repeatDelay: 1, delay: 2.1 },
                opacity: { duration: 1.4, repeat: Infinity, repeatType: "mirror", delay: 2.1 },
              }}
            />
          </div>

          <div
            className={cn(
              "relative rounded-2xl bg-card/95 backdrop-blur-md border border-border shadow-xl overflow-hidden",
              className
            )}
          >
            {children}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default SignInCardShell;
