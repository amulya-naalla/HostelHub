"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Lock, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { LouvreProgress, type LouvreStage } from "@/components/ui/louvre-progress";
import { COMPLAINT_CATEGORY_LABELS } from "@/lib/constants";
import { formatIstDateTime } from "@/lib/time";

const COMPLAINT_STAGES: LouvreStage[] = [
  { key: "REPORTED", label: "Reported" },
  { key: "PENDING", label: "Pending" },
  { key: "ONGOING", label: "Ongoing" },
  { key: "RESOLVED", label: "Resolved" },
  { key: "CLOSED", label: "Closed" },
];

function mapProgress(status: string, reopenReason: string | null, rejectReason: string | null) {
  switch (status.toUpperCase()) {
    case "REPORTED":
      return { currentIndex: 0, allCompleted: false };
    case "PENDING":
      return { currentIndex: 1, allCompleted: false };
    case "ONGOING":
      return { currentIndex: 2, allCompleted: false };
    case "RESOLVED":
      return { currentIndex: 3, allCompleted: false };
    case "CLOSED":
      return { currentIndex: 4, allCompleted: true };
    case "REOPENED":
      return {
        currentIndex: 2,
        allCompleted: false,
        note: reopenReason ? `Reopened: ${reopenReason}` : "Reopened",
      };
    case "REJECTED":
      return {
        currentIndex: -1,
        allCompleted: false,
        note: rejectReason ? `Rejected: ${rejectReason}` : "Rejected",
      };
    default:
      return { currentIndex: 0, allCompleted: false };
  }
}

interface DetailData {
  complaint: {
    id: string;
    title: string;
    category: string;
    description: string;
    imageUrl: string | null;
    status: string;
    assigneeRole: string;
    hostelName: string;
    isPrivate: boolean;
    duplicateOf: { id: string; title: string; status: string } | null;
    linkedOrderId: string | null;
    rejectReason: string | null;
    reopenReason: string | null;
    escalatedToWardenAt: string | null;
    escalatedToAdminAt: string | null;
    createdAt: string;
    isMine: boolean;
    authorLabel: string;
    upvoteCount: number;
    myUpvoted: boolean;
  };
  events: {
    id: string;
    fromStatus: string | null;
    toStatus: string;
    note: string | null;
    at: string;
    actor: { name: string; role: string } | null;
  }[];
}

export default function ComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<DetailData | null>(null);
  const [role, setRole] = useState<string>("STUDENT");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [acting, setActing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [meRes, cRes] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch(`/api/complaints/${id}`, { cache: "no-store" }),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setRole(me.user?.role ?? "STUDENT");
      }
      if (!cRes.ok) {
        const err = await cRes.json();
        setError(err.error || "Could not load complaint.");
        return;
      }
      setData(await cRes.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const updateStatus = async (toStatus: string, requireNote = false) => {
    if (requireNote && !note.trim()) {
      setError("Please enter a reason in the note box first.");
      return;
    }
    setActing(true);
    setError(null);
    try {
      const res = await fetch(`/api/complaints/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status", toStatus, note: note.trim() || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Action failed.");
        return;
      }
      setNote("");
      await load();
    } finally {
      setActing(false);
    }
  };

  const toggleUpvote = async () => {
    const res = await fetch(`/api/complaints/${id}/upvote`, { method: "POST" });
    if (res.ok) await load();
  };

  if (loading) return <LoadingState label="Loading complaint…" />;
  if (!data) return <ErrorBanner message={error || "Complaint not found."} />;

  const c = data.complaint;
  const isStaff = role !== "STUDENT";
  const prog = mapProgress(c.status, c.reopenReason, c.rejectReason);

  return (
    <div className="space-y-8">
      <div>
        <Button asChild variant="outline" size="sm">
          <Link href="/complaints">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All complaints
          </Link>
        </Button>
      </div>

      {error && <ErrorBanner message={error} />}

      <section className="space-y-5 border-b border-border pb-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
          <span className="font-semibold text-rust-text">
            {COMPLAINT_CATEGORY_LABELS[
              c.category as keyof typeof COMPLAINT_CATEGORY_LABELS
            ] ?? c.category}
          </span>
          <span className="text-muted-foreground">Owner: {c.assigneeRole}</span>
          {c.isPrivate && (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Private
            </span>
          )}
          {c.escalatedToAdminAt && (
            <span className="inline-flex items-center gap-1 font-medium text-sos">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Escalated to Admin
            </span>
          )}
          {!c.escalatedToAdminAt && c.escalatedToWardenAt && (
            <span className="inline-flex items-center gap-1 font-medium text-amber-text">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Escalated to Warden
            </span>
          )}
        </div>

        <div>
          <h1 className="font-display text-3xl font-bold leading-[1.08] tracking-[-0.02em] text-foreground lg:text-4xl">
            {c.title}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {c.hostelName} · Raised by {c.authorLabel} · {formatIstDateTime(c.createdAt)} IST
          </p>
        </div>

        <LouvreProgress
          stages={COMPLAINT_STAGES}
          currentIndex={prog.currentIndex}
          allCompleted={prog.allCompleted}
          note={prog.note}
        />

        <p className="max-w-3xl whitespace-pre-wrap text-base leading-relaxed text-foreground">
          {c.description}
        </p>

        {c.imageUrl && (
          <img
            src={c.imageUrl}
            alt="Complaint attachment"
            className="max-h-96 w-auto rounded-xl border border-border object-contain"
          />
        )}

        {c.duplicateOf && (
          <p className="text-sm text-muted-foreground">
            Marked duplicate of{" "}
            <Link
              href={`/complaints/${c.duplicateOf.id}`}
              className="font-semibold text-amber-text hover:underline"
            >
              {c.duplicateOf.title}
            </Link>
          </p>
        )}

        {c.linkedOrderId && (
          <p className="text-sm text-muted-foreground">
            Linked to laundry order{" "}
            <Link
              href={`/laundry/${c.linkedOrderId}`}
              className="font-semibold text-amber-text hover:underline"
            >
              View order
            </Link>
          </p>
        )}

        {!c.isPrivate && (
          <Button
            size="sm"
            variant={c.myUpvoted ? "default" : "outline"}
            disabled={c.isMine}
            onClick={toggleUpvote}
          >
            <ThumbsUp className="h-4 w-4" aria-hidden="true" />
            <span>
              {c.myUpvoted ? "Upvoted" : "Upvote anonymously"} ({c.upvoteCount})
            </span>
          </Button>
        )}
      </section>

      {/* Actions */}
      <section className="space-y-3 rounded-xl border border-border bg-panel p-5">
        <h2 className="font-display text-xl font-bold text-foreground">Actions</h2>
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional note (required when rejecting or reopening)"
        />
        <div className="flex flex-wrap gap-2">
          {isStaff && c.status === "REPORTED" && (
            <Button size="sm" disabled={acting} onClick={() => updateStatus("PENDING")}>
              Acknowledge (Pending)
            </Button>
          )}
          {isStaff && ["REPORTED", "PENDING", "REOPENED"].includes(c.status) && (
            <Button size="sm" disabled={acting} onClick={() => updateStatus("ONGOING")}>
              Start work (Ongoing)
            </Button>
          )}
          {isStaff && ["PENDING", "ONGOING", "REOPENED"].includes(c.status) && (
            <Button size="sm" disabled={acting} onClick={() => updateStatus("RESOLVED")}>
              Mark resolved
            </Button>
          )}
          {isStaff &&
            ["REPORTED", "PENDING", "ONGOING", "REOPENED"].includes(c.status) && (
              <Button
                size="sm"
                variant="destructive"
                disabled={acting}
                onClick={() => updateStatus("REJECTED", true)}
              >
                Reject
              </Button>
            )}
          {(c.isMine || role === "ADMIN") && c.status === "RESOLVED" && (
            <>
              <Button size="sm" disabled={acting} onClick={() => updateStatus("CLOSED")}>
                Confirm fix (Close)
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={acting}
                onClick={() => updateStatus("REOPENED", true)}
              >
                Reopen issue
              </Button>
            </>
          )}
        </div>
      </section>

      {/* Status History */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-foreground">Status history</h2>
        <div className="divide-y divide-border border-y border-border">
          {data.events.map((ev) => (
            <div key={ev.id} className="space-y-1.5 py-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <StatusBadge status={ev.toStatus} />
                <span className="text-muted-foreground">
                  {ev.actor ? `${ev.actor.name} (${ev.actor.role})` : "System"} ·{" "}
                  {formatIstDateTime(ev.at)} IST
                </span>
              </div>
              {ev.note && <p className="text-sm text-foreground">{ev.note}</p>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
