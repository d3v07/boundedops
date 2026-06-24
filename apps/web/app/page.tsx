import { Hero } from "@/components/landing/Hero";
import { EfficiencyStrip } from "@/components/landing/EfficiencyStrip";
import { AgentsCapabilities } from "@/components/landing/AgentsCapabilities";
import { ArclHandshake } from "@/components/landing/ArclHandshake";
import { ToolBrokerGating } from "@/components/landing/ToolBrokerGating";
import { EfficiencyProof } from "@/components/landing/EfficiencyProof";
import { SafetyBoundaries } from "@/components/landing/SafetyBoundaries";
import { FinalCta } from "@/components/landing/FinalCta";

/**
 * Landing page — scroll-driven, 8-section layout.
 * Each section is a self-contained "use client" component.
 * This shell is a server component (no "use client" directive).
 */
export default function LandingPage() {
  return (
    <>
      {/* 1. Hero — TextReveal headline + AgentSociety constellation */}
      <Hero />

      {/* 2. Efficiency trust strip — CountUp stats on scroll */}
      <EfficiencyStrip />

      {/* 3. Agent capabilities — Stagger SpotlightCards + pathLength icons */}
      <AgentsCapabilities />

      {/* 4. ARCL handshake — pinned scrollytelling, contract fills step-by-step */}
      <ArclHandshake />

      {/* 5. Tool Broker gating — animated token travels path, gate opens/blocks */}
      <ToolBrokerGating />

      {/* 6. Efficiency proof — spring bar chart, honest baseline comparison */}
      <EfficiencyProof />

      {/* 7. Safety boundaries — blur-fade-in badge trio */}
      <SafetyBoundaries />

      {/* 8. Final CTA — ScrollSeal ring completes on arrive */}
      <FinalCta />
    </>
  );
}
