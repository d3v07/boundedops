"use client";

import { useScroll, useSpring, motion, useReducedMotion } from "framer-motion";

export function ScrollProgressBar() {
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 200,
    damping: 30,
    restDelta: 0.001,
  });

  if (reduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: "2px",
        background: "#0f766e",
        transformOrigin: "left",
        scaleX,
        zIndex: 9999,
        pointerEvents: "none",
      }}
    />
  );
}
