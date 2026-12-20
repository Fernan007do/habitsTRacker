"use client";

type Point = { clientX: number; clientY: number };

/** Confetti chiquito desde donde tocaste, con el color de la categoría. */
export async function celebrate(point: Point | null, color: string, big = false) {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { default: confetti } = await import("canvas-confetti");
  const origin = point
    ? { x: point.clientX / window.innerWidth, y: point.clientY / window.innerHeight }
    : { x: 0.5, y: 0.3 };

  void confetti({
    particleCount: big ? 120 : 24,
    spread: big ? 100 : 50,
    startVelocity: big ? 40 : 22,
    scalar: big ? 0.9 : 0.6,
    ticks: big ? 200 : 90,
    gravity: 1.1,
    origin,
    colors: big ? [color, "#FBBF24", "#F472B6", "#60A5FA", "#34D399"] : [color, "#ffffff"],
    disableForReducedMotion: true,
  });
}
