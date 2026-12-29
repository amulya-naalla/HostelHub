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
  const [reopenOpen, setReopenOpen] = useState(false);
  const [acting, setActing] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);
  const [dupCandidates, setDupCandidates] = useState<
    { id: string; title: string; status: string }[]
  >([]);
  const [dupLoading, setDupLoading] = useState(false);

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
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Action failed.");
        return;
      }
      setNote("");
      await load();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setActing(false);
    }
  };

  const toggleUpvote = async () => {
    const res = await fetch(`/api/complaints/${id}/upvote`, { method: "POST" });
    if (res.ok) await load();
  };

  const openDuplicatePicker = async () => {
    setDupOpen(true);
    setDupLoading(true);
    try {
      const res = await fetch(
        `/api/complaints/similar?q=${encodeURIComponent(data?.complaint.title ?? "")}`
      );
      if (res.ok) {
        const d = await res.json();
        setDupCandidates(
          (d.matches || []).filter((m: { id: string }) => m.id !== id)
        );
      }
    } finally {
      setDupLoading(false);
    }
  };

  const markDuplicate = async (duplicateOfId: string) => {
    setActing(true);
    setError(null);
    try {
      const res = await fetch(`/api/complaints/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "markDuplicate",
          duplicateOfId,
          note: note.trim() || "Marked as duplicate by staff",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not mark duplicate.");
        return;
      }
      setDupOpen(false);
      await load();
    } finally {
      setActing(false);
    }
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

        {role === "STUDENT" && !c.isPrivate && (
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
        {role !== "STUDENT" && !c.isPrivate && (
          <span className="text-sm text-muted-foreground">
            {c.upvoteCount} {c.upvoteCount === 1 ? "vote" : "votes"}
          </span>
        )}
      </section>

      {/* Actions — full staff panel, or minimal confirm/reopen only for student's resolved issue */}
      {isStaff ? (
      <section className="space-y-3 rounded-xl border border-border bg-panel p-5">
        <h2 className="font-display text-xl font-bold text-foreground">Actions</h2>
        {error && <ErrorBanner message={error} />}
        <Textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Optional note (required when rejecting)"
        />
        <div className="flex flex-wrap gap-2">
          {c.status === "REPORTED" && (
            <Button size="sm" disabled={acting} onClick={() => updateStatus("PENDING")}>
              Acknowledge (Pending)
            </Button>
          )}
          {["REPORTED", "PENDING", "REOPENED"].includes(c.status) && (
            <Button size="sm" disabled={acting} onClick={() => updateStatus("ONGOING")}>
              Start work (Ongoing)
            </Button>
          )}
          {["PENDING", "ONGOING", "REOPENED"].includes(c.status) && (
            <Button size="sm" disabled={acting} onClick={() => updateStatus("RESOLVED")}>
              Mark resolved
            </Button>
          )}
          {["REPORTED", "PENDING", "ONGOING", "REOPENED"].includes(c.status) && (
            <Button
              size="sm"
              variant="destructive"
              disabled={acting}
              onClick={() => updateStatus("REJECTED", true)}
            >
              Reject
            </Button>
          )}
          {role === "ADMIN" && c.status === "RESOLVED" && (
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
          {!c.duplicateOf && (
            <Button
              size="sm"
              variant="outline"
              disabled={acting}
              onClick={openDuplicatePicker}
            >
              Mark as duplicate…
            </Button>
          )}
        </div>

        {dupOpen && (
          <div className="space-y-2 rounded-lg border border-border bg-raised/50 p-4">
            <p className="text-sm font-semibold text-foreground">
              Mark this complaint as a duplicate of:
            </p>
            {dupLoading ? (
              <p className="text-xs text-muted-foreground">Finding similar complaints…</p>
            ) : dupCandidates.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No similar open complaints found. Ask the reporter for the original complaint link.
              </p>
            ) : (
              <div className="divide-y divide-border">
                {dupCandidates.slice(0, 8).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 py-2 text-sm"
                  >
                    <Link
                      href={`/complaints/${m.id}`}
                      className="min-w-0 flex-1 truncate font-medium text-foreground hover:text-amber-text hover:underline"
                    >
                      {m.title}
                    </Link>
                    <StatusBadge status={m.status} />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={acting}
                      onClick={() => markDuplicate(m.id)}
                    >
                      Use as original
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
      ) : c.isMine && c.status === "RESOLVED" ? (
        <section className="space-y-3 rounded-xl border border-border bg-panel p-5">
          {error && <ErrorBanner message={error} />}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={acting} onClick={() => updateStatus("CLOSED")}>
              Confirm fix (Close)
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={acting}
              onClick={() => setReopenOpen((v) => !v)}
            >
              Reopen issue
            </Button>
          </div>
          {reopenOpen && (
            <div className="space-y-2 pt-2">
              <Textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Tell staff why this issue needs to be reopened"
              />
              <Button size="sm" disabled={acting} onClick={() => updateStatus("REOPENED", true)}>
                Submit reopen request
              </Button>
            </div>
          )}
        </section>
      ) : null}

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
