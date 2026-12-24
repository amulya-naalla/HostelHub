"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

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
    <div className="space-y-1">
      {broadcasts.map((b) => (
        <div
          key={b.id}
          className={`w-full px-4 py-3 text-white ${
            b.severity === "EMERGENCY"
              ? "bg-red-600"
              : b.severity === "WARNING"
              ? "bg-amber-600"
              : "bg-blue-700"
          }`}
        >
          <div className="mx-auto flex max-w-4xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="text-sm font-bold leading-tight">{b.title}</p>
                <p className="text-xs opacity-95">{b.message}</p>
              </div>
            </div>
            <Button
              size="sm"
              variant="secondary"
              disabled={acking === b.id}
              onClick={() => acknowledge(b.id)}
              className="shrink-0 bg-white text-slate-900 hover:bg-slate-100"
            >
              <CheckCircle2 className="h-4 w-4" />
              {acking === b.id ? "Saving..." : "I'm safe"}
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}
