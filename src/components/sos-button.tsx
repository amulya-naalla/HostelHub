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
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <button
          type="button"
          onPointerDown={startHold}
          onPointerUp={cancelHold}
          onPointerLeave={cancelHold}
          onPointerCancel={cancelHold}
          onKeyDown={(e) => {
            if ((e.key === " " || e.key === "Enter") && !e.repeat && !holding) {
              e.preventDefault();
              startHold();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === " " || e.key === "Enter") cancelHold();
          }}
          disabled={sending}
          className="relative flex min-h-[64px] flex-1 select-none items-center justify-center gap-2 overflow-hidden rounded-lg bg-sos px-5 py-3 text-base font-bold text-white transition-opacity hover:opacity-95 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber disabled:opacity-65"
        >
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 bg-black/30"
            style={{ width: `${progress}%` }}
          />
          <span className="relative z-10 flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              {sending
                ? "Sending SOS…"
                : holding
                ? `Keep holding… ${Math.round(progress)}%`
                : "Hold 2 seconds for SOS"}
            </span>
          </span>
        </button>

        <a
          href={`tel:${emergencyPhone}`}
          className="inline-flex min-h-[64px] shrink-0 items-center justify-center gap-2 rounded-lg border border-border-strong bg-panel px-5 text-base font-semibold text-foreground transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
        >
          <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Call {emergencyPhone}</span>
        </a>
      </div>
      <p className="text-xs text-muted-foreground">
        HostelHub does not replace calling emergency services ({emergencyPhone}).
      </p>
      {message && (
        <p
          role="status"
          className="rounded-lg border border-sos/45 bg-sos/10 px-3.5 py-2.5 text-sm font-medium text-foreground"
        >
          {message}
        </p>
      )}
    </div>
  );
}
