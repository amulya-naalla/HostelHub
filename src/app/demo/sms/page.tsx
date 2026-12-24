"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Smartphone, ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, LoadingState } from "@/components/ui/states";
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
    <div className="mx-auto min-h-screen max-w-lg space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <Button asChild variant="outline" size="sm">
          <Link href="/dashboard">
            <ArrowLeft className="h-4 w-4" /> Back
          </Link>
        </Button>
        <Button variant="ghost" size="sm" onClick={load}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <Card className="border-amber-500/40 bg-amber-500/10">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Smartphone className="h-5 w-5 text-amber-700 dark:text-amber-300" />
            Parent&apos;s Phone Simulator (Demo Mode)
          </CardTitle>
          <CardDescription>
            Simulated SMS outbox shown only when <code>DEMO_MODE=true</code>. Outpass OTPs appear here instead of being sent over a telecom gateway.
          </CardDescription>
        </CardHeader>
      </Card>

      {disabled ? (
        <EmptyState title="Simulator disabled" description="Enable DEMO_MODE=true to inspect simulated SMS messages." />
      ) : loading ? (
        <LoadingState />
      ) : messages.length === 0 ? (
        <EmptyState title="No SMS messages yet" description="Create an outpass to see the parent OTP SMS arrive here." />
      ) : (
        <div className="space-y-3">
          {messages.map((m) => (
            <Card key={m.id}>
              <CardContent className="space-y-1.5 p-4">
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span className="font-mono font-semibold text-foreground">{m.toNumber}</span>
                  <span>{formatIstDateTime(m.createdAt)} IST</span>
                </div>
                <p className="rounded-lg bg-muted p-3 text-sm leading-relaxed">{m.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
