"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/**
 * Pocket entrance: one critically-damped spring (bounce 0), reduced-motion
 * renders static. Used on the pass only — never on the claim route.
 */
export function SpringIn({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const reduce = useReducedMotion();
  if (reduce) return <>{children}</>;
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", bounce: 0, duration: 0.45, delay }}
    >
      {children}
    </motion.div>
  );
}
