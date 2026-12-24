"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ThumbsUp, Lock, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { COMPLAINT_CATEGORY_LABELS } from "@/lib/constants";
import { formatIstDateTime } from "@/lib/time";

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
        setError(err.error || "Could not load complaint");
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
        setError(json.error || "Action failed");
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

  if (loading) return <LoadingState />;
  if (!data) return <ErrorBanner message={error || "Not found"} />;

  const c = data.complaint;
  const isStaff = role !== "STUDENT";

  return (
    <div className="space-y-4">
      <Button asChild variant="outline" size="sm">
        <Link href="/complaints">
          <ArrowLeft className="h-4 w-4" /> All complaints
        </Link>
      </Button>

      {error && <ErrorBanner message={error} />}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={c.status} />
            <Badge variant="outline">
              {COMPLAINT_CATEGORY_LABELS[c.category as keyof typeof COMPLAINT_CATEGORY_LABELS] ?? c.category}
            </Badge>
            <Badge variant="secondary">Owner: {c.assigneeRole}</Badge>
            {c.isPrivate && (
              <Badge variant="secondary">
                <Lock className="mr-1 h-3 w-3" /> Private
              </Badge>
            )}
            {c.escalatedToAdminAt && (
              <Badge variant="danger">
                <AlertTriangle className="mr-1 h-3 w-3" /> Escalated to Admin
              </Badge>
            )}
            {!c.escalatedToAdminAt && c.escalatedToWardenAt && (
              <Badge variant="warning">
                <AlertTriangle className="mr-1 h-3 w-3" /> Escalated to Warden
              </Badge>
            )}
          </div>
          <CardTitle className="mt-2 text-lg">{c.title}</CardTitle>
          <p className="text-xs text-muted-foreground">
            {c.hostelName} · Raised by {c.authorLabel} · {formatIstDateTime(c.createdAt)} IST
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{c.description}</p>

          {c.imageUrl && (
            <img
              src={c.imageUrl}
              alt="Complaint attachment"
              className="max-h-80 w-auto rounded-lg border object-contain"
            />
          )}

          {c.duplicateOf && (
            <div className="rounded-lg border bg-muted/50 p-2.5 text-xs">
              Marked duplicate of{" "}
              <Link href={`/complaints/${c.duplicateOf.id}`} className="font-semibold text-primary underline">
                {c.duplicateOf.title}
              </Link>
            </div>
          )}

          {c.linkedOrderId && (
            <div className="rounded-lg border bg-muted/50 p-2.5 text-xs">
              Linked to laundry order{" "}
              <Link href={`/laundry/${c.linkedOrderId}`} className="font-semibold text-primary underline">
                View order
              </Link>
            </div>
          )}

          {!c.isPrivate && (
            <Button
              size="sm"
              variant={c.myUpvoted ? "default" : "outline"}
              disabled={c.isMine}
              onClick={toggleUpvote}
            >
              <ThumbsUp className="h-4 w-4" />
              {c.myUpvoted ? "Upvoted" : "Upvote anonymously"} ({c.upvoteCount})
            </Button>
          )}
        </CardContent>
      </Card>

      {/* Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Actions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note (required when rejecting or reopening)..."
          />
          <div className="flex flex-wrap gap-2">
            {isStaff && c.status === "REPORTED" && (
              <Button size="sm" disabled={acting} onClick={() => updateStatus("PENDING")}>
                Acknowledge (Pending)
              </Button>
            )}
            {isStaff && ["REPORTED", "PENDING", "REOPENED"].includes(c.status) && (
              <Button size="sm" disabled={acting} onClick={() => updateStatus("ONGOING")}>
                Start Work (Ongoing)
              </Button>
            )}
            {isStaff && ["PENDING", "ONGOING", "REOPENED"].includes(c.status) && (
              <Button
                size="sm"
                variant="default"
                disabled={acting}
                onClick={() => updateStatus("RESOLVED")}
              >
                Mark Resolved
              </Button>
            )}
            {isStaff && ["REPORTED", "PENDING", "ONGOING", "REOPENED"].includes(c.status) && (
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
                  Confirm Fix (Close)
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={acting}
                  onClick={() => updateStatus("REOPENED", true)}
                >
                  Reopen Issue
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Timeline */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Status History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.events.map((ev) => (
            <div key={ev.id} className="border-l-2 border-primary/40 pl-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={ev.toStatus} />
                <span className="text-muted-foreground">
                  {ev.actor ? `${ev.actor.name} (${ev.actor.role})` : "System"} ·{" "}
                  {formatIstDateTime(ev.at)} IST
                </span>
              </div>
              {ev.note && <p className="mt-1 text-foreground">{ev.note}</p>}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
