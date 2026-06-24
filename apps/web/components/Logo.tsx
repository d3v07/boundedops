"use client";

import Image from "next/image";
import { useReducedMotion, motion } from "framer-motion";

/* ─────────────────────────────────────────────────────────────────────────────
   LogoMark — the circuit-board mark (rounded square + channels + orange node)
   Server-safe when not importing motion; kept "use client" because the
   spinner needs it and they live in the same file.
───────────────────────────────────────────────────────────────────────────── */
interface LogoMarkProps {
  size?: number;
  className?: string;
}

export function LogoMark({ size = 32, className }: LogoMarkProps) {
  return (
    <Image
      src="/logo-mark.png"
      alt="BoundedOps"
      width={size}
      height={size}
      className={className}
      priority
      style={{ display: "block" }}
    />
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   LogoLockup — mark + "BoundedOps" wordmark (4:1 aspect)
───────────────────────────────────────────────────────────────────────────── */
interface LogoLockupProps {
  className?: string;
  height?: number;
}

export function LogoLockup({ height = 32, className }: LogoLockupProps) {
  // lockup is 2508×627 → aspect ≈ 4:1
  const width = Math.round(height * 4);
  return (
    <Image
      src="/logo-lockup.png"
      alt="BoundedOps"
      width={width}
      height={height}
      className={className}
      priority
      style={{ display: "block", width: `${width}px`, height: `${height}px` }}
    />
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   LogoSpinner — "circuit powering up" loader

   Layers (bottom → top):
   1. LogoMark — the static circuit mark
   2. Breathing scale on the whole mark (subtle, 1 → 1.04 → 1)
   3. Horizontal scan beam: a narrow white-to-transparent gradient sweeps
      top-to-bottom across the mark, clipped to the mark's bounding box.
      Reads as a "scan line" lighting up the circuit.
   4. Orange node pulse: an absolute-positioned glowing dot at the node
      position (~67%, 42% of the mark) that pulses scale + glow.
───────────────────────────────────────────────────────────────────────────── */
interface LogoSpinnerProps {
  size?: number;
  label?: string;
}

export function LogoSpinner({ size = 48, label = "Loading…" }: LogoSpinnerProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return (
      <div role="status" aria-live="polite" className="inline-flex flex-col items-center gap-2">
        <LogoMark size={size} />
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  // Orange node sits at roughly 67% x, 42% y of the mark square
  const nodeX = size * 0.67;
  const nodeY = size * 0.42;
  const nodeDot = Math.max(4, size * 0.092); // ~4.4px at 48

  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex flex-col items-center gap-2"
    >
      {/* Breathing wrapper */}
      <motion.div
        style={{ position: "relative", width: size, height: size }}
        animate={{ scale: [1, 1.04, 1] }}
        transition={{
          duration: 2.4,
          ease: "easeInOut",
          repeat: Infinity,
          repeatType: "loop",
        }}
      >
        {/* Base mark */}
        <LogoMark size={size} />

        {/* Scan beam — sweeps top → bottom, clipped to the mark */}
        <motion.div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: size * 0.16, // match the mark's rounded corners
            overflow: "hidden",
            pointerEvents: "none",
          }}
        >
          <motion.div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              height: size * 0.35,
              background:
                "linear-gradient(to bottom, transparent 0%, rgba(255,255,255,0.18) 40%, rgba(255,255,255,0.32) 50%, rgba(255,255,255,0.18) 60%, transparent 100%)",
            }}
            animate={{ top: ["-35%", "110%"] }}
            transition={{
              duration: 1.8,
              ease: "linear",
              repeat: Infinity,
              repeatDelay: 0.6,
            }}
          />
        </motion.div>

        {/* Orange node pulse */}
        <motion.div
          aria-hidden="true"
          style={{
            position: "absolute",
            left: nodeX - nodeDot / 2,
            top: nodeY - nodeDot / 2,
            width: nodeDot,
            height: nodeDot,
            borderRadius: "2px",
            backgroundColor: "#f97316",
            pointerEvents: "none",
          }}
          animate={{
            scale: [1, 1.6, 1],
            opacity: [1, 0.6, 1],
            boxShadow: [
              "0 0 0px 0px rgba(249,115,22,0)",
              "0 0 8px 3px rgba(249,115,22,0.7)",
              "0 0 0px 0px rgba(249,115,22,0)",
            ],
          }}
          transition={{
            duration: 1.6,
            ease: "easeInOut",
            repeat: Infinity,
            repeatType: "loop",
            delay: 0.3,
          }}
        />
      </motion.div>

      {/* Visible + sr-only label */}
      <span className="sr-only">{label}</span>
    </div>
  );
}
