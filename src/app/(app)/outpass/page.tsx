"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Smartphone, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { formatIstDateTime } from "@/lib/time";

interface OutpassRow {
  id: string;
  studentName: string;
  hostelName: string;
  destination: string;
  reason: string;
  outAt: string;
  expectedInAt: string;
  status: string;
  late: boolean;
  createdAt: string;
}

function defaultIstInput(hoursAhead: number): string {
  const dt = new Date(Date.now() + hoursAhead * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(dt);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

export default function OutpassPage() {
  const [items, setItems] = useState<OutpassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [outAt, setOutAt] = useState(defaultIstInput(2));
  const [expectedInAt, setExpectedInAt] = useState(defaultIstInput(26));
  const [destination, setDestination] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/outpass", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.outpasses || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const createOutpass = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/outpass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outAt, expectedInAt, destination, reason }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to create outpass");
        return;
      }
      setShowForm(false);
      setDestination("");
      setReason("");
      window.location.href = `/outpass/${data.id}`;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Outpass</h1>
          <p className="text-xs text-muted-foreground">
            Parent OTP approval → Warden review → Gate QR scan
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/demo/sms">
              <Smartphone className="h-4 w-4" /> SMS
            </Link>
          </Button>
          <Button size="sm" onClick={() => setShowForm((v) => !v)}>
            {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {showForm ? "Close" : "Request"}
          </Button>
        </div>
      </div>

      {showForm && (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle>New Outpass Request</CardTitle>
            <CardDescription>
              A 6-digit OTP SMS stating dates and reason will be sent to your registered parent number.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {error && <ErrorBanner message={error} />}
            <form onSubmit={createOutpass} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Leaving (IST)</Label>
                  <Input
                    type="datetime-local"
                    required
                    value={outAt}
                    onChange={(e) => setOutAt(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Expected Return (IST)</Label>
                  <Input
                    type="datetime-local"
                    required
                    value={expectedInAt}
                    onChange={(e) => setExpectedInAt(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Destination</Label>
                <Input
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g., Home — Hyderabad"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Reason</Label>
                <Textarea
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Family function over the weekend"
                />
              </div>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Send Parent OTP &amp; Create Outpass
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          title="No outpasses yet"
          description="Request an outpass to trigger parent OTP verification."
        />
      ) : (
        <div className="space-y-2.5">
          {items.map((o) => (
            <Link key={o.id} href={`/outpass/${o.id}`} className="block">
              <Card className="transition hover:border-primary/40">
                <CardContent className="space-y-1.5 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={o.status} />
                      {o.late && <Badge variant="danger">Late</Badge>}
                    </div>
                    <span className="text-[11px] text-muted-foreground">{o.hostelName}</span>
                  </div>
                  <p className="text-sm font-semibold">{o.destination}</p>
                  <p className="text-xs text-muted-foreground">
                    {o.studentName} · {o.reason}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Out: {formatIstDateTime(o.outAt)} · Back: {formatIstDateTime(o.expectedInAt)} IST
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
