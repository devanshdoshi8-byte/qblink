import React, { Children, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

export interface AnimatedContentProps {
  children: React.ReactNode;
  distance?: number;
  direction?: "vertical" | "horizontal";
  reverse?: boolean;
  duration?: number;
  ease?: string;
  blur?: number;
  stagger?: number;
  threshold?: number;
  delay?: number;
  className?: string;
}

export const AnimatedContent: React.FC<AnimatedContentProps> = ({
  children,
  distance = 40,
  direction = "vertical",
  reverse = false,
  duration = 0.55,
  blur = 0,
  stagger = 0.06,
  threshold = 0.1,
  delay = 0,
  className = "",
}) => {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  const sign = reverse ? -1 : 1;
  const initialOffset = direction === "horizontal" ? { x: distance * sign, y: 0 } : { x: 0, y: distance * sign };
  const items = Children.toArray(children);

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div ref={ref} className={className}>
      {items.map((child, idx) => (
        <motion.div
          key={idx}
          initial={{
            opacity: 0,
            ...initialOffset,
            filter: blur > 0 ? `blur(${blur}px)` : undefined,
          }}
          animate={
            visible
              ? { opacity: 1, x: 0, y: 0, filter: blur > 0 ? "blur(0px)" : undefined }
              : undefined
          }
          transition={{
            duration,
            delay: delay + idx * stagger,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          {child}
        </motion.div>
      ))}
    </div>
  );
};

export default AnimatedContent;
