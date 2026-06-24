"use client";

/**
 * Motion.tsx — BoundedOps animation primitives
 * Calm Governance design: tasteful, GPU-friendly (transform+opacity only),
 * fully reduced-motion safe.
 *
 * Exports:
 *   Reveal, Stagger, StaggerItem, CountUp, MagneticButton,
 *   Marquee, AuroraBackground, SpotlightCard, DotGrid,
 *   TextReveal, Tilt
 */

import {
  motion,
  useReducedMotion,
  useInView,
  useMotionValue,
  useTransform,
  animate,
  useSpring,
  type Variants,
} from "framer-motion";
import {
  useRef,
  useEffect,
  useCallback,
  type ReactNode,
  type ElementType,
  type MouseEvent,
} from "react";

// ─── Shared spring config ────────────────────────────────────────────────────

const SPRING_GENTLE = { stiffness: 200, damping: 28, mass: 0.8 };
const SPRING_SNAPPY = { stiffness: 300, damping: 30, mass: 0.6 };

// ─── Reveal ──────────────────────────────────────────────────────────────────

export interface RevealProps {
  children: ReactNode;
  delay?: number;
  y?: number;
  once?: boolean;
  className?: string;
}

/**
 * Scroll-triggered fade + rise.
 * Reduced-motion: renders children fully visible, no animation.
 */
export function Reveal({
  children,
  delay = 0,
  y = 16,
  once = true,
  className,
}: RevealProps) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, margin: "-80px" }}
      transition={{ duration: 0.52, ease: [0.22, 0.7, 0.25, 1], delay }}
    >
      {children}
    </motion.div>
  );
}

// ─── Stagger ─────────────────────────────────────────────────────────────────

export interface StaggerProps {
  children: ReactNode;
  gap?: number;
  className?: string;
}

export interface StaggerItemProps {
  children: ReactNode;
  className?: string;
}

const staggerContainerVariants: Variants = {
  hidden: {},
  visible: (gap: number) => ({
    transition: { staggerChildren: gap },
  }),
};

const staggerItemVariants: Variants = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.48, ease: [0.22, 0.7, 0.25, 1] },
  },
};

const staggerItemReducedVariants: Variants = {
  hidden: { opacity: 1, y: 0 },
  visible: { opacity: 1, y: 0 },
};

/**
 * Container that staggers children into view on scroll.
 * Reduced-motion: all children visible immediately.
 */
export function Stagger({ children, gap = 0.06, className }: StaggerProps) {
  return (
    <motion.div
      className={className}
      variants={staggerContainerVariants}
      custom={gap}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-60px" }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Individual item inside a Stagger container.
 * Reduced-motion: immediately visible (variants return visible state at rest).
 */
export function StaggerItem({ children, className }: StaggerItemProps) {
  const reduced = useReducedMotion();

  return (
    <motion.div
      className={className}
      variants={reduced ? staggerItemReducedVariants : staggerItemVariants}
    >
      {children}
    </motion.div>
  );
}

// ─── CountUp ─────────────────────────────────────────────────────────────────

export interface CountUpProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

/**
 * Animates from 0 → value when scrolled into view.
 * Reduced-motion: shows final value immediately.
 * Uses motion value + useTransform for zero React re-renders during animation.
 */
export function CountUp({
  value,
  decimals = 0,
  prefix = "",
  suffix = "",
  className,
}: CountUpProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  const mv = useMotionValue(reduced ? value : 0);
  const display = useTransform(mv, (v) => {
    const formatted = v.toFixed(decimals);
    return `${prefix}${formatted}${suffix}`;
  });

  useEffect(() => {
    if (!inView || reduced) return;
    const ctrl = animate(mv, value, {
      duration: 1.4,
      ease: [0.22, 0.7, 0.25, 1],
    });
    return () => ctrl.stop();
  }, [inView, mv, value, reduced]);

  if (reduced) {
    const formatted = value.toFixed(decimals);
    return (
      <span ref={ref} className={`tnum${className ? ` ${className}` : ""}`}>
        {prefix}{formatted}{suffix}
      </span>
    );
  }

  return (
    <motion.span
      ref={ref}
      className={`tnum${className ? ` ${className}` : ""}`}
    >
      {display}
    </motion.span>
  );
}

// ─── MagneticButton ──────────────────────────────────────────────────────────

export interface MagneticButtonProps {
  children: ReactNode;
  strength?: number;
  className?: string;
  /** Unused: wrapper always renders as a block-level span. Kept for API surface. */
  as?: ElementType;
}

/**
 * Wrapper that magnetically pulls toward the cursor on hover.
 * Render as a span/div — wrap your real <button> or <a> inside.
 * Reduced-motion: static, no tracking.
 */
export function MagneticButton({
  children,
  strength = 0.3,
  className,
}: MagneticButtonProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const x = useSpring(0, SPRING_SNAPPY);
  const y = useSpring(0, SPRING_SNAPPY);

  const handleMove = useCallback(
    (e: MouseEvent<HTMLSpanElement>) => {
      if (!ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      x.set((e.clientX - cx) * strength);
      y.set((e.clientY - cy) * strength);
    },
    [x, y, strength]
  );

  const handleLeave = useCallback(() => {
    x.set(0);
    y.set(0);
  }, [x, y]);

  if (reduced) {
    return <span className={className}>{children}</span>;
  }

  return (
    <motion.span
      ref={ref}
      className={`inline-block${className ? ` ${className}` : ""}`}
      style={{ x, y }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
    >
      {children}
    </motion.span>
  );
}

// ─── Marquee ─────────────────────────────────────────────────────────────────

export interface MarqueeProps {
  children: ReactNode;
  speed?: number;
  reverse?: boolean;
  className?: string;
  pauseOnHover?: boolean;
}

/**
 * Infinite horizontal scroll strip with edge fade masks.
 * Reduced-motion: static strip, no scrolling.
 */
export function Marquee({
  children,
  speed = 30,
  reverse = false,
  className,
  pauseOnHover = true,
}: MarqueeProps) {
  const reduced = useReducedMotion();
  // duration = travel 100% of width at `speed` px/s; we use % so speed is relative
  // CSS animation handles the loop; duration in seconds = 100 / speed * (arbitrary unit)
  // We pick a base of 40s at speed=30 → duration = 40 * (30 / speed)
  const duration = `${40 * (30 / speed)}s`;

  const maskStyle: React.CSSProperties = {
    maskImage:
      "linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)",
    WebkitMaskImage:
      "linear-gradient(to right, transparent 0%, black 10%, black 90%, transparent 100%)",
  };

  if (reduced) {
    return (
      <div
        className={`overflow-hidden${className ? ` ${className}` : ""}`}
        style={maskStyle}
        aria-hidden="true"
      >
        <div className="flex gap-8 whitespace-nowrap">{children}</div>
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden${className ? ` ${className}` : ""}`}
      style={maskStyle}
      aria-hidden="true"
    >
      <div
        className={`flex gap-8 whitespace-nowrap motion-marquee${pauseOnHover ? " motion-marquee--pause-hover" : ""}`}
        style={{
          animationDuration: duration,
          animationDirection: reverse ? "reverse" : "normal",
        }}
      >
        {/* Duplicate for seamless loop */}
        {children}
        {children}
      </div>
    </div>
  );
}

// ─── AuroraBackground ────────────────────────────────────────────────────────

export interface AuroraBackgroundProps {
  className?: string;
}

/**
 * Very subtle animated gradient mesh for light theme hero backgrounds.
 * 3 large radial blobs (teal + faint orange) drifting slowly.
 * aria-hidden, pointer-events-none, absolutely positioned.
 * Reduced-motion: static gradient, no drift.
 */
export function AuroraBackground({ className }: AuroraBackgroundProps) {
  const reduced = useReducedMotion();

  const base = `absolute inset-0 overflow-hidden pointer-events-none${className ? ` ${className}` : ""}`;

  if (reduced) {
    return (
      <div className={base} aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 60% 50% at 20% 30%, #0f766e0d 0%, transparent 70%), radial-gradient(ellipse 50% 60% at 80% 70%, #f973160a 0%, transparent 70%)",
          }}
        />
      </div>
    );
  }

  return (
    <div className={base} aria-hidden="true">
      {/* Blob 1 — teal, top-left drift */}
      <div className="motion-aurora-blob motion-aurora-blob--1" />
      {/* Blob 2 — teal soft, bottom-right drift */}
      <div className="motion-aurora-blob motion-aurora-blob--2" />
      {/* Blob 3 — orange accent, center-right */}
      <div className="motion-aurora-blob motion-aurora-blob--3" />
    </div>
  );
}

// ─── SpotlightCard ───────────────────────────────────────────────────────────

export interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
}

/**
 * Card with a cursor-follow radial glow (subtle teal).
 * Uses CSS vars --mx/--my set via ref to avoid React state.
 * Reduced-motion: plain card with no glow tracking.
 */
export function SpotlightCard({ children, className }: SpotlightCardProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = useCallback((e: MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    ref.current.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    ref.current.style.setProperty("--my", `${e.clientY - rect.top}px`);
  }, []);

  const base = `relative overflow-hidden rounded border border-line bg-bg${className ? ` ${className}` : ""}`;

  if (reduced) {
    return <div className={base}>{children}</div>;
  }

  return (
    <div
      ref={ref}
      className={`${base} motion-spotlight`}
      onMouseMove={handleMove}
    >
      {children}
    </div>
  );
}

// ─── DotGrid ─────────────────────────────────────────────────────────────────

export interface DotGridProps {
  className?: string;
}

/**
 * Faint dotted background pattern via CSS radial-gradient.
 * Pure static — aria-hidden, pointer-events-none.
 */
export function DotGrid({ className }: DotGridProps) {
  return (
    <div
      className={`absolute inset-0 pointer-events-none${className ? ` ${className}` : ""}`}
      aria-hidden="true"
      style={{
        backgroundImage:
          "radial-gradient(circle, var(--ink-4) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
        opacity: 0.35,
      }}
    />
  );
}

// ─── TextReveal ──────────────────────────────────────────────────────────────

export interface TextRevealProps {
  text: string;
  className?: string;
  delay?: number;
  as?: ElementType;
}

const wordVariants: Variants = {
  hidden: { opacity: 0, y: "100%" },
  visible: {
    opacity: 1,
    y: "0%",
    transition: { duration: 0.44, ease: [0.22, 0.7, 0.25, 1] },
  },
};

/**
 * Splits text into words and staggers them up+in (overflow-hidden mask per word).
 * Reduced-motion: renders plain text node.
 */
export function TextReveal({
  text,
  className,
  delay = 0,
  as: Tag = "span",
}: TextRevealProps) {
  const reduced = useReducedMotion();
  const words = text.split(" ");

  if (reduced) {
    const El = Tag as ElementType;
    return <El className={className}>{text}</El>;
  }

  const containerVariants: Variants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: 0.055,
        delayChildren: delay,
      },
    },
  };

  return (
    <motion.span
      className={`inline-flex flex-wrap gap-x-[0.25em]${className ? ` ${className}` : ""}`}
      variants={containerVariants}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, margin: "-60px" }}
    >
      {words.map((word, i) => (
        <span
          key={i}
          style={{ overflow: "hidden", display: "inline-block" }}
        >
          <motion.span
            style={{ display: "inline-block" }}
            variants={wordVariants}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </motion.span>
  );
}

// ─── Tilt ────────────────────────────────────────────────────────────────────

export interface TiltProps {
  children: ReactNode;
  max?: number;
  className?: string;
}

/**
 * Subtle 3D tilt toward cursor on hover. Spring physics, perspective.
 * Reduced-motion: static, no tilt.
 */
export function Tilt({ children, max = 8, className }: TiltProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const rotateX = useSpring(0, SPRING_GENTLE);
  const rotateY = useSpring(0, SPRING_GENTLE);

  const handleMove = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      if (!ref.current) return;
      const rect = ref.current.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width - 0.5;  // -0.5 → 0.5
      const py = (e.clientY - rect.top) / rect.height - 0.5;
      rotateY.set(px * max * 2);
      rotateX.set(-py * max * 2);
    },
    [rotateX, rotateY, max]
  );

  const handleLeave = useCallback(() => {
    rotateX.set(0);
    rotateY.set(0);
  }, [rotateX, rotateY]);

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      className={className}
      style={{
        rotateX,
        rotateY,
        transformPerspective: 800,
        transformStyle: "preserve-3d",
      }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
    >
      {children}
    </motion.div>
  );
}
