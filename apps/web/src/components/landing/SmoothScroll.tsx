"use client";
// Lenis inertia scrolling for the landing page only (inside the app it would fight dialogs and inner
// scroll areas). Lenis honours prefers-reduced-motion itself: scrolling becomes 1:1 and jumps instant.
// It scrolls the real window, so ReceiptPile's scroll listener keeps working unchanged.
import { ReactLenis } from "lenis/react";
import "lenis/dist/lenis.css";

export function SmoothScroll() {
  return (
    <ReactLenis
      root
      options={{
        lerp: 0.08, // lower = more glide; 0.08 feels weighty without lagging the wheel
        wheelMultiplier: 0.9,
        anchors: true, // the target's scroll-mt-20 clears the sticky header; an offset too doubled it (raw web-landing)
        stopInertiaOnNavigate: true,
      }}
    />
  );
}
