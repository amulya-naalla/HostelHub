"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/states";
import { LouvreProgress, type LouvreStage } from "@/components/ui/louvre-progress";
import { formatIstDateTime } from "@/lib/time";

const OUTPASS_STAGES: LouvreStage[] = [
  { key: "REQUEST", label: "Request" },
  { key: "AWAITING_PARENT", label: "Parent OTP" },
  { key: "PENDING_WARDEN", label: "Warden approval" },
  { key: "APPROVED", label: "Approved" },
];

function mapOutpassProgress(status: string, late: boolean) {
  switch (status.toUpperCase()) {
    case "AWAITING_PARENT":
      return { currentIndex: 1, allCompleted: false };
    case "PENDING_WARDEN":
      return { currentIndex: 2, allCompleted: false };
    case "APPROVED":
      return { currentIndex: 3, allCompleted: false };
    case "OUT":
      return {
        currentIndex: 3,
        allCompleted: true,
        note: late ? "Outside campus (late)." : "Outside campus.",
      };
    case "RETURNED":
      return {
        currentIndex: 3,
        allCompleted: true,
        note: late ? "Returned (marked late)." : "Returned.",
      };
    case "REJECTED":
      return { currentIndex: -1, allCompleted: false, note: "Rejected." };
    case "CANCELLED":
      return { currentIndex: -1, allCompleted: false, note: "Cancelled." };
    case "EXPIRED":
      return { currentIndex: -1, allCompleted: false, note: "Expired." };
    default:
      return { currentIndex: 0, allCompleted: false };
  }
}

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
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/outpass", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.outpasses || []);
      } else {
        setError("Could not load outpasses. Please try again.");
      }
    } catch {
      setError("Could not reach the server. Please refresh.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const cancelOutpass = async (id: string, destination: string) => {
    if (!window.confirm(`Cancel your outpass to ${destination}?`)) return;
    setError(null);
    setNotice(null);
    setCancellingId(id);
    try {
      const res = await fetch(`/api/outpass/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not cancel outpass.");
        return;
      }
      setNotice(`Outpass to ${destination} cancelled.`);
      await load();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setCancellingId(null);
    }
  };

  const createOutpass = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!outAt || !expectedInAt) {
      setError("Please enter both departure and expected return times.");
      return;
    }
    if (new Date(expectedInAt).getTime() <= new Date(outAt).getTime()) {
      setError("Expected return time must be after departure time.");
      return;
    }
    if (destination.trim().length < 2) {
      setError("Destination must be at least 2 characters.");
      return;
    }
    if (reason.trim().length < 3) {
      setError("Reason must be at least 3 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/outpass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outAt, expectedInAt, destination, reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to create outpass.");
        return;
      }
      setShowForm(false);
      setDestination("");
      setReason("");
      window.location.href = `/outpass/${data.id}`;
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground lg:text-[48px]">
            Outpass
          </h1>
          <p className="text-sm text-muted-foreground">
            Request, parent OTP, warden approval and single-use gate QR scan.
          </p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>
          {showForm ? (
            <>
              <X className="h-4 w-4" aria-hidden="true" />
              Close form
            </>
          ) : (
            <>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Request outpass
            </>
          )}
        </Button>
      </div>

      {showForm && (
        <section className="space-y-4 rounded-xl border border-amber-text/70 bg-panel p-5 dark:border-amber">
          <div>
            <h2 className="font-display text-2xl font-bold text-foreground">
              New outpass request
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              A 6-digit OTP SMS stating dates and reason goes to your registered parent number (check the Parent&apos;s phone button in demo mode).
            </p>
          </div>
          {error && <ErrorBanner message={error} />}
          <form noValidate onSubmit={createOutpass} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="op-out">Leaving (IST)</Label>
                <Input
                  id="op-out"
                  type="datetime-local"
                  required
                  value={outAt}
                  onChange={(e) => setOutAt(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="op-in">Expected return (IST)</Label>
                <Input
                  id="op-in"
                  type="datetime-local"
                  required
                  value={expectedInAt}
                  onChange={(e) => setExpectedInAt(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="op-dest">Destination</Label>
              <Input
                id="op-dest"
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                placeholder="Home — Hyderabad"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="op-reason">Reason</Label>
              <Textarea
                id="op-reason"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Family function over the weekend"
              />
            </div>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Sending OTP…" : "Send parent OTP and create outpass"}
            </Button>
          </form>
        </section>
      )}

      {!showForm && error && <ErrorBanner message={error} />}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-rust/40 bg-rust/10 px-4 py-3 text-sm font-medium text-foreground"
        >
          {notice}
        </p>
      )}

      {loading ? (
        <LoadingState label="Loading outpasses…" />
      ) : items.length === 0 ? (
        <EmptyState
          title="No outpasses yet"
          description="Select Request outpass before you leave to start parent OTP verification."
          action={
            <Button onClick={() => setShowForm(true)}>Request outpass</Button>
          }
        />
      ) : (
        <div className="divide-y divide-border border-y border-border">
          {items.map((o) => {
            const prog = mapOutpassProgress(o.status, o.late);
            const canCancel = ["AWAITING_PARENT", "PENDING_WARDEN", "APPROVED"].includes(o.status);
            return (
              <div key={o.id} className="space-y-3 py-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <Link
                    href={`/outpass/${o.id}`}
                    className="min-w-0 flex-1 space-y-1.5 rounded-lg focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-lg font-bold text-foreground hover:text-amber-text">
                        {o.destination}
                      </p>
                      <span className="text-xs text-muted-foreground">{o.hostelName}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {o.studentName} · {o.reason}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Out: {formatIstDateTime(o.outAt)} · Back: {formatIstDateTime(o.expectedInAt)} IST
                    </p>
                  </Link>
                  {canCancel && (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={cancellingId === o.id}
                      onClick={() => cancelOutpass(o.id, o.destination)}
                      className="shrink-0"
                    >
                      {cancellingId === o.id ? "Cancelling…" : "Cancel outpass"}
                    </Button>
                  )}
                </div>
                <Link
                  href={`/outpass/${o.id}`}
                  className="block rounded-lg focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  <LouvreProgress
                    stages={OUTPASS_STAGES}
                    currentIndex={prog.currentIndex}
                    allCompleted={prog.allCompleted}
                    note={prog.note}
                  />
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
