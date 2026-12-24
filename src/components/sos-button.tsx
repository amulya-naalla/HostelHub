"use client";

import { useRef, useState } from "react";
import { PhoneCall, ShieldAlert } from "lucide-react";

export function SosHoldButton({
  emergencyPhone = "112",
  onTriggered,
}: {
  emergencyPhone?: string;
  onTriggered?: () => void;
}) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);

  const cancelHold = () => {
    setHolding(false);
    setProgress(0);
    if (timerRef.current) {
      cancelAnimationFrame(timerRef.current);
      timerRef.current = null;
    }
  };

  const triggerSos = async () => {
    setSending(true);
    setMessage(null);
    let latitude: number | undefined;
    let longitude: number | undefined;

    if (navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 3000,
          });
        });
        latitude = pos.coords.latitude;
        longitude = pos.coords.longitude;
      } catch {
        // Location is optional
      }
    }

    try {
      const res = await fetch("/api/sos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          locationText: latitude ? "GPS shared" : "Hostel campus (no GPS)",
          latitude,
          longitude,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || "Could not send SOS");
      } else {
        setMessage("SOS alert sent to your warden and security.");
        onTriggered?.();
      }
    } catch {
      setMessage("Network error. Call emergency services immediately.");
    } finally {
      setSending(false);
    }
  };

  const startHold = () => {
    if (sending) return;
    setHolding(true);
    setMessage(null);
    startRef.current = performance.now();

    const step = (now: number) => {
      const elapsed = now - startRef.current;
      const pct = Math.min(100, (elapsed / 2000) * 100);
      setProgress(pct);
      if (elapsed >= 2000) {
        cancelHold();
        triggerSos();
        return;
      }
      timerRef.current = requestAnimationFrame(step);
    };
    timerRef.current = requestAnimationFrame(step);
  };

  return (
    <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="button"
          onPointerDown={startHold}
          onPointerUp={cancelHold}
          onPointerLeave={cancelHold}
          onPointerCancel={cancelHold}
          disabled={sending}
          className="relative flex flex-1 select-none items-center justify-center gap-2 overflow-hidden rounded-lg bg-red-600 px-4 py-3 text-sm font-bold text-white shadow-sm active:scale-[0.99] disabled:opacity-70"
        >
          <span
            className="absolute inset-y-0 left-0 bg-red-800/60 transition-[width] duration-75"
            style={{ width: `${progress}%` }}
          />
          <span className="relative z-10 flex items-center gap-2">
            <ShieldAlert className="h-5 w-5" />
            {sending
              ? "Sending SOS..."
              : holding
              ? `Keep holding... ${Math.round(progress)}%`
              : "Press & hold 2s for SOS"}
          </span>
        </button>

        <a
          href={`tel:${emergencyPhone}`}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-card px-4 py-3 text-sm font-semibold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40"
        >
          <PhoneCall className="h-4 w-4" />
          Call {emergencyPhone}
        </a>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        HostelHub does not replace calling emergency services ({emergencyPhone}).
      </p>
      {message && (
        <p className="mt-1.5 text-xs font-medium text-red-700 dark:text-red-300">
          {message}
        </p>
      )}
    </div>
  );
}
