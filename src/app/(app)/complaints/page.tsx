"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Lock, Plus, ThumbsUp, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/states";
import { LouvreProgress, type LouvreStage } from "@/components/ui/louvre-progress";
import { COMPLAINT_CATEGORIES, COMPLAINT_CATEGORY_LABELS } from "@/lib/constants";
import { formatIstDateTime } from "@/lib/time";
import { stripImageMetadata } from "@/lib/client-image";

const COMPLAINT_STAGES: LouvreStage[] = [
  { key: "REPORTED", label: "Reported" },
  { key: "PENDING", label: "Pending" },
  { key: "ONGOING", label: "Ongoing" },
  { key: "RESOLVED", label: "Resolved" },
  { key: "CLOSED", label: "Closed" },
];

function mapComplaintProgress(
  status: string,
  reopenReason?: string | null,
  rejectReason?: string | null
): { currentIndex: number; allCompleted: boolean; note?: string } {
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

interface ComplaintRow {
  id: string;
  title: string;
  category: string;
  description: string;
  imageUrl?: string | null;
  status: string;
  assigneeRole: string;
  hostelName: string;
  isPrivate: boolean;
  rejectReason?: string | null;
  reopenReason?: string | null;
  escalatedToWardenAt: string | null;
  escalatedToAdminAt: string | null;
  createdAt: string;
  isMine: boolean;
  authorLabel: string;
  upvoteCount: number;
  myUpvoted: boolean;
}

interface SimilarMatch {
  id: string;
  title: string;
  category: string;
  status: string;
  isMine: boolean;
  upvoteCount: number;
  myUpvoted: boolean;
}

export default function ComplaintsPage() {
  const [complaints, setComplaints] = useState<ComplaintRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCategory, setFilterCategory] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [showForm, setShowForm] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  // Create form state
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>("electrical");
  const [description, setDescription] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [linkedOrderId, setLinkedOrderId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [similar, setSimilar] = useState<SimilarMatch[]>([]);
  const [role, setRole] = useState("STUDENT");
  const isQueueStaff = ["MESS_STAFF", "LAUNDRY_STAFF", "MAINTENANCE"].includes(role);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setRole(d.user?.role ?? "STUDENT"))
      .catch(() => {});
  }, []);

  const load = async () => {
    setLoading(true);
    setListError(null);
    try {
      const params = new URLSearchParams();
      if (filterCategory !== "ALL") params.set("category", filterCategory);
      if (filterStatus !== "ALL") params.set("status", filterStatus);
      const res = await fetch(`/api/complaints?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setComplaints(data.complaints || []);
      } else {
        setListError("Could not load complaints. Please try again.");
      }
    } catch {
      setListError("Could not reach the server. Please refresh.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterCategory, filterStatus]);

  useEffect(() => {
    const order = new URLSearchParams(window.location.search).get("order");
    if (order) {
      setLinkedOrderId(order);
      setCategory("laundry");
      setShowForm(true);
    }
  }, []);

  useEffect(() => {
    if (!showForm || title.trim().length < 3) {
      setSimilar([]);
      return;
    }
    const t = setTimeout(async () => {
      const res = await fetch(
        `/api/complaints/similar?q=${encodeURIComponent(title)}&category=${encodeURIComponent(category)}`
      );
      if (res.ok) {
        const data = await res.json();
        setSimilar(data.matches || []);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [showForm, title, category]);

  const [upvoting, setUpvoting] = useState<Set<string>>(new Set());

  const toggleUpvote = async (id: string) => {
    if (upvoting.has(id)) return;
    const current =
      complaints.find((c) => c.id === id) ?? similar.find((s) => s.id === id);
    if (!current) return;

    const optimistic = {
      upvoteCount: current.upvoteCount + (current.myUpvoted ? -1 : 1),
      myUpvoted: !current.myUpvoted,
    };
    const revert = {
      upvoteCount: current.upvoteCount,
      myUpvoted: current.myUpvoted,
    };

    setListError(null);
    setUpvoting((prev) => new Set(prev).add(id));
    const patch = <T extends { id: string; upvoteCount: number; myUpvoted: boolean }>(
      list: T[],
      values: { upvoteCount: number; myUpvoted: boolean }
    ) => list.map((x) => (x.id === id ? { ...x, ...values } : x));
    setComplaints((prev) => patch(prev, optimistic));
    setSimilar((prev) => patch(prev, optimistic));

    try {
      const res = await fetch(`/api/complaints/${id}/upvote`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setListError(data.error || "Could not update upvote.");
        setComplaints((prev) => patch(prev, revert));
        setSimilar((prev) => patch(prev, revert));
        return;
      }
      setComplaints((prev) => patch(prev, data));
      setSimilar((prev) => patch(prev, data));
    } catch {
      setListError("Could not update upvote.");
      setComplaints((prev) => patch(prev, revert));
      setSimilar((prev) => patch(prev, revert));
    } finally {
      setUpvoting((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setUploading(true);
    try {
      const clean = await stripImageMetadata(file);
      const fd = new FormData();
      fd.append("file", clean);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || "Upload failed. Use JPG, PNG, or WebP under 5 MB.");
        return;
      }
      setImageUrl(data.url);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Image processing failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (title.trim().length < 5) {
      setFormError("Title must be at least 5 characters.");
      return;
    }
    if (description.trim().length < 10) {
      setFormError("Description must be at least 10 characters.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, category, description, isPrivate, imageUrl, linkedOrderId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || "Could not submit complaint.");
        return;
      }
      setTitle("");
      setDescription("");
      setIsPrivate(false);
      setImageUrl(null);
      setLinkedOrderId(null);
      setShowForm(false);
      await load();
    } catch {
      setFormError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground lg:text-[48px]">
            Complaints
          </h1>
          <p className="text-sm text-muted-foreground">
            Track issues with clear owners, status history and anonymous upvotes.
          </p>
        </div>
        {role === "STUDENT" && (
          <Button onClick={() => setShowForm((v) => !v)}>
            {showForm ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Close form
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                New issue
              </>
            )}
          </Button>
        )}
      </div>

      {showForm && (
        <section className="space-y-4 rounded-xl border border-amber-text/60 bg-panel p-5 dark:border-amber/60">
          <div>
            <h2 className="font-display text-2xl font-bold text-foreground">
              Raise a complaint
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Automatically routed to the right team. Up to 5 new complaints per day.
            </p>
          </div>
          {formError && <ErrorBanner message={formError} />}
          {linkedOrderId && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-raised/60 px-3.5 py-2.5 text-sm">
              <span className="text-foreground">
                This complaint will be linked to laundry order{" "}
                <span className="font-mono font-semibold">{linkedOrderId}</span> and routed to laundry staff.
              </span>
              <button
                type="button"
                onClick={() => setLinkedOrderId(null)}
                className="inline-flex min-h-[44px] items-center text-sm font-semibold text-muted-foreground hover:text-foreground"
              >
                Unlink
              </button>
            </div>
          )}
          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="c-cat">Category</Label>
                <select
                  id="c-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="flex min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 text-base text-foreground focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  {COMPLAINT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {COMPLAINT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-foreground">
                  <input
                    id="c-private"
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                    className="h-4 w-4 accent-amber"
                  />
                  <Lock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span>Private (visible only to you and staff)</span>
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c-title">Title</Label>
              <Input
                id="c-title"
                required
                minLength={5}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Corridor tube light flickering on 1st floor"
              />
            </div>

            {similar.length > 0 && (
              <div className="space-y-2 rounded-lg border border-amber-text/50 bg-raised/50 p-4 dark:border-amber/50">
                <p className="text-sm font-semibold text-amber-text">
                  Similar open complaints found — upvote instead of duplicating?
                </p>
                <div className="divide-y divide-border">
                  {similar.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                    >
                      <Link
                        href={`/complaints/${s.id}`}
                        className="min-w-0 flex-1 truncate font-medium text-foreground hover:text-amber-text hover:underline"
                      >
                        {s.title}
                      </Link>
                      <Button
                        type="button"
                        size="sm"
                        variant={s.myUpvoted ? "default" : "outline"}
                        disabled={s.isMine || upvoting.has(s.id)}
                        onClick={() => toggleUpvote(s.id)}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {s.myUpvoted ? "Upvoted" : "Upvote"} ({s.upvoteCount})
                        </span>
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="c-desc">Description</Label>
              <Textarea
                id="c-desc"
                required
                minLength={10}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the exact room or floor and the issue."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="c-photo">
                Optional photo (JPG, PNG, or WebP, max 5 MB — metadata stripped)
              </Label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg border border-border-strong bg-transparent px-4 text-sm font-semibold text-foreground hover:bg-raised">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {uploading ? "Processing…" : imageUrl ? "Replace photo" : "Choose photo"}
                  </span>
                  <input
                    id="c-photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleImage}
                  />
                </label>
                {imageUrl && (
                  <div className="flex items-center gap-3">
                    <img
                      src={imageUrl}
                      alt="Uploaded complaint preview"
                      className="h-16 w-16 rounded-lg border border-border object-cover"
                    />
                    <div className="space-y-1">
                      <span className="block text-sm font-medium text-rust-text">Photo attached</span>
                      <button
                        type="button"
                        onClick={() => setImageUrl(null)}
                        className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
                      >
                        Remove photo
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <Button type="submit" disabled={submitting || uploading}>
              {submitting ? "Submitting…" : "Submit complaint"}
            </Button>
          </form>
        </section>
      )}

      {/* Filters — queue staff see their routed complaints directly */}
      {!isQueueStaff && (
      <div className="flex flex-wrap gap-3">
        <div className="flex flex-col gap-1">
          <Label htmlFor="filter-category" className="sr-only">
            Filter by category
          </Label>
          <select
            id="filter-category"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="min-h-[44px] rounded-lg border border-border-strong bg-panel px-3.5 text-sm text-foreground focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            <option value="ALL">All categories</option>
            {COMPLAINT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {COMPLAINT_CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="filter-status" className="sr-only">
            Filter by status
          </Label>
          <select
            id="filter-status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="min-h-[44px] rounded-lg border border-border-strong bg-panel px-3.5 text-sm text-foreground focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
          >
            <option value="ALL">All statuses</option>
            <option value="REPORTED">Reported</option>
            <option value="PENDING">Pending</option>
            <option value="ONGOING">Ongoing</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
            <option value="REOPENED">Reopened</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>
      </div>
      )}

      {listError && <ErrorBanner message={listError} />}

      {loading ? (
        <LoadingState label="Loading complaints…" />
      ) : complaints.length === 0 ? (
        <EmptyState
          title="No complaints found"
          description="Clear the filters or select New issue to report a problem in your hostel."
        />
      ) : (
        <div className="divide-y divide-border border-y border-border">
          {complaints.map((c) => {
            const catLabel =
              COMPLAINT_CATEGORY_LABELS[
                c.category as keyof typeof COMPLAINT_CATEGORY_LABELS
              ] ?? c.category;
            const prog = mapComplaintProgress(
              c.status,
              c.reopenReason,
              c.rejectReason
            );

            return (
              <article
                key={c.id}
                className="flex flex-col gap-4 py-6 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                      <span className="font-semibold text-rust-text">{catLabel}</span>
                      {c.isPrivate && (
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          Private
                        </span>
                      )}
                      {c.escalatedToAdminAt && (
                        <span className="inline-flex items-center gap-1 font-medium text-sos">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          Escalated (72h+)
                        </span>
                      )}
                      {!c.escalatedToAdminAt && c.escalatedToWardenAt && (
                        <span className="inline-flex items-center gap-1 font-medium text-amber-text">
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          Escalated (24h+)
                        </span>
                      )}
                    </div>
                    <Link
                      href={`/complaints/${c.id}`}
                      className="block text-lg font-bold leading-snug text-foreground hover:text-amber-text focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
                    >
                      {c.title}
                    </Link>
                    <p className="line-clamp-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                      {c.description}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {c.hostelName} · {c.authorLabel} · {formatIstDateTime(c.createdAt)} IST
                    </p>
                  </div>

                  {c.imageUrl && (
                    <Link
                      href={`/complaints/${c.id}`}
                      className="inline-block overflow-hidden rounded-lg border border-border focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
                    >
                      <img
                        src={c.imageUrl}
                        alt={`Attachment for ${c.title}`}
                        className="h-28 w-44 object-cover"
                      />
                    </Link>
                  )}

                  <LouvreProgress
                    stages={COMPLAINT_STAGES}
                    currentIndex={prog.currentIndex}
                    allCompleted={prog.allCompleted}
                    note={prog.note}
                  />
                </div>

                {role === "STUDENT" && (
                <Button
                  type="button"
                  size="sm"
                  variant={c.myUpvoted ? "default" : "outline"}
                  disabled={c.isMine || c.isPrivate || upvoting.has(c.id)}
                  onClick={() => toggleUpvote(c.id)}
                  aria-label={
                    c.isMine
                      ? `Cannot upvote your own complaint (${c.upvoteCount} votes)`
                      : c.isPrivate
                      ? `Private complaint (${c.upvoteCount} votes)`
                      : `${c.myUpvoted ? "Remove upvote" : "Upvote anonymously"} (${c.upvoteCount} votes)`
                  }
                  title={
                    c.isMine
                      ? "You cannot upvote your own complaint"
                      : "Anonymous upvote"
                  }
                  className="shrink-0 self-start sm:min-w-[84px]"
                >
                  <ThumbsUp className="h-4 w-4" aria-hidden="true" />
                  <span className="font-bold">{c.upvoteCount}</span>
                </Button>
                )}
                {role !== "STUDENT" && (
                  <span className="shrink-0 self-start rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-muted-foreground">
                    {c.upvoteCount} {c.upvoteCount === 1 ? "vote" : "votes"}
                  </span>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
