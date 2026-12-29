"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

interface VenueCode {
  id: string;
  venue: string;
  sport: string;
  checkInCode: string | null;
}

export default function DemoVenueCodesPage() {
  const [venues, setVenues] = useState<VenueCode[]>([]);
  const [disabled, setDisabled] = useState(false);

  const load = async () => {
    try {
      const res = await fetch("/api/demo/venue-codes", { cache: "no-store" });
      if (res.status === 404) {
        setDisabled(true);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setVenues(data.venues || []);
      }
    } catch {
      // keep last data
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="font-display text-[22px] font-bold tracking-[-0.02em]">
              HostelHub
            </Link>
            <span className="rounded-full bg-amber px-2.5 py-0.5 text-[11px] font-bold text-on-amber">
              VENUE DISPLAY · DEMO
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={load}>
              <RefreshCw className="h-4 w-4" /> Refresh
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/dashboard">
                <ArrowLeft className="h-4 w-4" /> App
              </Link>
            </Button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 py-6">
        <h1 className="font-display text-2xl font-bold">Venue Check-In Codes</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          One check-in code per court or facility. Show this screen at each venue — students enter the code in the app to check in.
        </p>

        {disabled ? (
          <p className="mt-6 rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            Venue display is only available in demo mode.
          </p>
        ) : venues.length === 0 ? (
          <p className="mt-6 rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            No active sports venues found.
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {venues.map((v) => (
              <div
                key={v.id}
                className={cn(
                  "rounded-2xl border bg-card p-4 text-center shadow-sm",
                  !v.checkInCode && "opacity-50"
                )}
              >
                <p className="truncate text-xs font-semibold text-muted-foreground">{v.venue}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{v.sport}</p>
                {v.checkInCode ? (
                  <p className="mt-2 font-mono text-3xl font-bold tracking-[0.22em]">
                    {v.checkInCode}
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">No code</p>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
