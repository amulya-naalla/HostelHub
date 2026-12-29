"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { ThemeToggle } from "@/components/theme-toggle";
import { formatIstDateTime } from "@/lib/time";

interface SmsRow {
  id: string;
  toNumber: string;
  body: string;
  context: string | null;
  createdAt: string;
}

export default function DemoSmsPage() {
  const [messages, setMessages] = useState<SmsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [disabled, setDisabled] = useState(false);

  const load = async () => {
    try {
      const res = await fetch("/api/demo/sms", { cache: "no-store" });
      if (res.status === 404) {
        setDisabled(true);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="font-display text-[22px] font-bold leading-none tracking-[-0.02em] text-foreground"
            >
              HostelHub
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={load}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8">
        <div className="space-y-1.5">
          <h1 className="flex items-center gap-2.5 font-display text-3xl font-bold leading-[1.08] tracking-[-0.02em] text-foreground sm:text-4xl">
            <Smartphone className="h-7 w-7 shrink-0 text-amber-text" aria-hidden="true" />
            <span>Parent&apos;s phone simulator</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Simulated SMS outbox shown only in demo mode (<code className="font-mono text-foreground">DEMO_MODE=true</code>). Outpass OTPs and password reset codes appear here instead of being sent over a telecom network.
          </p>
        </div>

        {disabled ? (
          <EmptyState
            title="Simulator disabled"
            description="Enable DEMO_MODE=true in your environment to view simulated parent OTP messages."
          />
        ) : loading ? (
          <LoadingState label="Loading messages…" />
        ) : messages.length === 0 ? (
          <EmptyState
            title="No SMS messages yet"
            description="Submit an outpass request to see the parent OTP message arrive here automatically."
          />
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border bg-panel">
            {messages.map((m) => (
              <article key={m.id} className="space-y-2 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="font-mono font-semibold text-foreground">{m.toNumber}</span>
                  <span>{formatIstDateTime(m.createdAt)} IST</span>
                </div>
                <p className="rounded-lg border border-border bg-raised/50 px-3.5 py-2.5 text-sm leading-relaxed text-foreground">
                  {m.body}
                </p>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
