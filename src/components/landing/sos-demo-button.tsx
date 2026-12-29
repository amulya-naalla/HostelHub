"use client";

import { useRef, useState } from "react";
import { PhoneCall, CheckCircle2 } from "lucide-react";

/**
 * Demo-only SOS hold button for the landing page.
 * NEVER calls /api/sos and NEVER requests browser geolocation.
 */
export function SosDemoButton() {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [triggered, setTriggered] = useState(false);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  const stopHold = () => {
    setHolding(false);
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (!triggered) setProgress(0);
  };

  const startHold = () => {
    setTriggered(false);
    setHolding(true);
    setProgress(0);
    startRef.current = performance.now();

    const tick = (now: number) => {
      const pct = Math.min(100, ((now - startRef.current) / 2000) * 100);
      setProgress(pct);
      if (pct >= 100) {
        setHolding(false);
        setTriggered(true);
        rafRef.current = null;
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onPointerDown={startHold}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onKeyDown={(e) => {
            if ((e.key === " " || e.key === "Enter") && !holding) startHold();
          }}
          onKeyUp={stopHold}
          className="relative flex h-12 min-w-[172px] select-none items-center justify-center overflow-hidden rounded-[6px] bg-[#C92A2F] px-6 text-sm font-semibold text-white shadow-lg shadow-[#C92A2F]/25 transition hover:brightness-110 active:scale-[0.98]"
        >
          <span
            className="absolute inset-y-0 left-0 bg-white/25 transition-[width] duration-75"
            style={{ width: `${progress}%` }}
          />
          <span className="relative z-10 flex items-center gap-2">
            {triggered ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Demo alert sent
              </>
            ) : holding ? (
              `Holding… ${Math.round(progress)}%`
            ) : (
              "Hold for SOS"
            )}
          </span>
        </button>

        <a
          href="tel:112"
          className="inline-flex h-12 items-center gap-2 rounded-[6px] border border-white/20 bg-[#14161D] px-4 text-sm font-medium text-white transition hover:bg-[#2a2e39]"
        >
          <PhoneCall className="h-4 w-4" />
          Call 112
        </a>
      </div>

      {triggered && (
        <p className="max-w-sm rounded-[6px] border border-white/20 bg-[#10131c] px-3 py-2 text-sm text-white">
          Preview only — no real alert or location was sent. Sign in inside the app to use live SOS.
        </p>
      )}
    </div>
  );
}
