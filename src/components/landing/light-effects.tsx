"use client";

import { useEffect, useRef } from "react";

/**
 * Drifting golden dusk dust motes for the hero scene.
 * Pure lightweight 2D canvas overlay; disabled under prefers-reduced-motion.
 */
export function DustOverlay({
  active,
  reducedMotion,
}: {
  active: boolean;
  reducedMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let w = 0;
    let h = 0;

    const resize = () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener("resize", resize);

    const motes = Array.from({ length: 42 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.9 + Math.random() * 1.9,
      vx: 0.08 + Math.random() * 0.22,
      vy: -0.05 - Math.random() * 0.14,
      a: 0.12 + Math.random() * 0.32,
      phase: Math.random() * Math.PI * 2,
    }));

    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      for (const m of motes) {
        m.x += m.vx + Math.sin(t * 0.0005 + m.phase) * 0.12;
        m.y += m.vy;
        if (m.x > w + 10) m.x = -10;
        if (m.y < -10) m.y = h + 10;
        const alpha = m.a * (0.65 + 0.35 * Math.sin(t * 0.0012 + m.phase));
        ctx.beginPath();
        ctx.fillStyle = `rgba(255, 224, 185, ${alpha.toFixed(3)})`;
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [active, reducedMotion]);

  if (reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[5] h-full w-full transition-opacity duration-700 ${
        active ? "opacity-100" : "opacity-0"
      }`}
    />
  );
}

/**
 * Calm CSS light overlays for night red window pulse and subtle facade window lights.
 */
export function NightWindowPulse({
  active,
  reducedMotion,
}: {
  active: boolean;
  reducedMotion: boolean;
}) {
  if (!active || reducedMotion) return null;
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[4] transition-opacity duration-1000"
    >
      <div
        className="absolute h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl animate-pulse"
        style={{
          left: "61.8%",
          top: "40.8%",
          background:
            "radial-gradient(circle, rgba(201,42,47,0.55) 0%, rgba(201,42,47,0.18) 45%, transparent 72%)",
          animationDuration: "2.8s",
        }}
      />
    </div>
  );
}
