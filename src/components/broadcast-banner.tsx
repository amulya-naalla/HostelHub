"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";

interface BroadcastItem {
  id: string;
  title: string;
  message: string;
  severity: string;
  acked: boolean;
  createdAt: string;
}

export function BroadcastBanner() {
  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>([]);
  const [acking, setAcking] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await fetch("/api/broadcasts?active=true", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setBroadcasts((data.broadcasts || []).filter((b: BroadcastItem) => !b.acked));
    } catch {
      // ignore transient network errors
    }
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
  }, []);

  const acknowledge = async (id: string) => {
    setAcking(id);
    try {
      const res = await fetch(`/api/broadcasts/${id}/ack`, { method: "POST" });
      if (res.ok) {
        setBroadcasts((prev) => prev.filter((b) => b.id !== id));
      }
    } finally {
      setAcking(null);
    }
  };

  if (broadcasts.length === 0) return null;

  return (
    <div className="divide-y divide-border">
      {broadcasts.map((b) => {
        const tone =
          b.severity === "EMERGENCY"
            ? "bg-sos text-white"
            : b.severity === "WARNING"
            ? "bg-amber text-on-amber"
            : "bg-rust text-white";
        const btnTone =
          b.severity === "WARNING"
            ? "border-on-amber/40 bg-on-amber text-amber hover:opacity-90"
            : "border-white/30 bg-white text-on-amber hover:opacity-90";

        return (
          <div key={b.id} className={`w-full px-4 py-3 lg:px-12 ${tone}`}>
            <div className="mx-auto flex max-w-[1440px] flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold leading-snug">{b.title}</p>
                  <p className="text-sm opacity-95">{b.message}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={acking === b.id}
                onClick={() => acknowledge(b.id)}
                className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-opacity disabled:opacity-60 ${btnTone}`}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {acking === b.id ? "Saving…" : "I'm safe"}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
