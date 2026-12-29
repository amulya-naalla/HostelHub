"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, LifeBuoy } from "lucide-react";

interface BroadcastItem {
  id: string;
  title: string;
  message: string;
  severity: string;
  acked: boolean;
  myResponse: "SAFE" | "NEED_HELP" | null;
  createdAt: string;
}

export function BroadcastBanner({ isStudent = false }: { isStudent?: boolean }) {
  const [broadcasts, setBroadcasts] = useState<BroadcastItem[]>([]);
  const [acking, setAcking] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await fetch("/api/broadcasts?active=true", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setBroadcasts(
        (data.broadcasts || []).filter((b: BroadcastItem) => !b.myResponse)
      );
    } catch {
      // ignore transient network errors
    }
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 8000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent]);

  const acknowledge = async (id: string, response: "SAFE" | "NEED_HELP") => {
    setAcking(`${id}:${response}`);
    try {
      const res = await fetch(`/api/broadcasts/${id}/ack`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ response }),
      });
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
        const replied = Boolean(b.myResponse);

        return (
          <div key={b.id} className={`w-full px-4 py-3 lg:px-12 ${tone}`}>
            <div className="mx-auto flex max-w-[1440px] flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold leading-snug">{b.title}</p>
                  <p className="text-sm opacity-95">{b.message}</p>
                  {replied && (
                    <p className="mt-1 text-xs font-semibold opacity-90">
                      {b.myResponse === "NEED_HELP"
                        ? "Help requested — warden and security have been alerted."
                        : "Marked safe. Thank you."}
                    </p>
                  )}
                </div>
              </div>
              {isStudent && !replied && (
                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={acking !== null}
                    onClick={() => acknowledge(b.id, "SAFE")}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border px-4 text-sm font-semibold transition-opacity disabled:opacity-60 ${btnTone}`}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {acking === `${b.id}:SAFE` ? "Saving…" : "I'm safe"}
                  </button>
                  <button
                    type="button"
                    disabled={acking !== null}
                    onClick={() => acknowledge(b.id, "NEED_HELP")}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-white/50 bg-transparent px-4 text-sm font-semibold text-white transition-opacity hover:bg-white/10 disabled:opacity-60"
                  >
                    <LifeBuoy className="h-4 w-4" aria-hidden="true" />
                    {acking === `${b.id}:NEED_HELP` ? "Sending…" : "I need help"}
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
