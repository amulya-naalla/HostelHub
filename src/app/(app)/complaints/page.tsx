"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  ThumbsUp,
  Lock,
  AlertTriangle,
  Upload,
  Loader2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { COMPLAINT_CATEGORIES, COMPLAINT_CATEGORY_LABELS } from "@/lib/constants";
import { formatIstDateTime } from "@/lib/time";
import { stripImageMetadata } from "@/lib/client-image";

interface ComplaintRow {
  id: string;
  title: string;
  category: string;
  description: string;
  status: string;
  assigneeRole: string;
  hostelName: string;
  isPrivate: boolean;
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

  // Create form state
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string>("electrical");
  const [description, setDescription] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [similar, setSimilar] = useState<SimilarMatch[]>([]);

  const load = async () => {
    setLoading(true);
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
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterCategory, filterStatus]);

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

  const toggleUpvote = async (id: string) => {
    const res = await fetch(`/api/complaints/${id}/upvote`, { method: "POST" });
    if (!res.ok) {
      const d = await res.json();
      alert(d.error || "Could not upvote");
      return;
    }
    const data = await res.json();
    setComplaints((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, upvoteCount: data.upvoteCount, myUpvoted: data.myUpvoted }
          : c
      )
    );
    setSimilar((prev) =>
      prev.map((s) =>
        s.id === id
          ? { ...s, upvoteCount: data.upvoteCount, myUpvoted: data.myUpvoted }
          : s
      )
    );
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
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Upload failed");
        return;
      }
      setImageUrl(data.url);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Image processing failed");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, category, description, isPrivate, imageUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Could not submit complaint");
        return;
      }
      setTitle("");
      setDescription("");
      setIsPrivate(false);
      setImageUrl(null);
      setShowForm(false);
      await load();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Complaints</h1>
          <p className="text-xs text-muted-foreground">
            Track issues with clear owners, status history &amp; anonymous upvotes
          </p>
        </div>
        <Button size="sm" onClick={() => setShowForm((v) => !v)}>
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? "Close" : "New issue"}
        </Button>
      </div>

      {showForm && (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle>Raise a Complaint</CardTitle>
            <CardDescription>
              Automatically routed to the right team. Up to 5 new complaints per day.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {formError && <ErrorBanner message={formError} />}
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="c-cat">Category</Label>
                  <select
                    id="c-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
                  >
                    {COMPLAINT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {COMPLAINT_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={isPrivate}
                      onChange={(e) => setIsPrivate(e.target.checked)}
                      className="h-4 w-4 rounded border"
                    />
                    <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                    Private (visible only to you and staff)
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
                  placeholder="e.g., Corridor tube light flickering on 1st floor"
                />
              </div>

              {similar.length > 0 && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                    Similar open complaints found — upvote instead of duplicating?
                  </p>
                  {similar.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 rounded-md bg-card px-2.5 py-2 text-xs"
                    >
                      <Link href={`/complaints/${s.id}`} className="font-medium hover:underline truncate">
                        {s.title}
                      </Link>
                      <Button
                        type="button"
                        size="sm"
                        variant={s.myUpvoted ? "default" : "outline"}
                        disabled={s.isMine}
                        onClick={() => toggleUpvote(s.id)}
                        className="shrink-0 h-7 px-2 text-xs"
                      >
                        <ThumbsUp className="h-3 w-3" />
                        {s.myUpvoted ? "Upvoted" : "Upvote"} ({s.upvoteCount})
                      </Button>
                    </div>
                  ))}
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
                  placeholder="Describe the exact room/floor and issue..."
                />
              </div>

              <div className="space-y-1.5">
                <Label>Optional Photo (JPG/PNG/WebP, max 5 MB — metadata stripped)</Label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium hover:bg-accent">
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? "Processing..." : imageUrl ? "Replace photo" : "Choose photo"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={handleImage}
                    />
                  </label>
                  {imageUrl && (
                    <span className="text-xs text-emerald-600 dark:text-emerald-400">
                      Photo attached
                    </span>
                  )}
                </div>
              </div>

              <Button type="submit" disabled={submitting || uploading}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit complaint
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="h-9 rounded-lg border bg-card px-2.5 text-xs"
        >
          <option value="ALL">All categories</option>
          {COMPLAINT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {COMPLAINT_CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="h-9 rounded-lg border bg-card px-2.5 text-xs"
        >
          <option value="ALL">All statuses</option>
          {["REPORTED", "PENDING", "ONGOING", "RESOLVED", "CLOSED", "REOPENED", "REJECTED"].map(
            (s) => (
              <option key={s} value={s}>
                {s}
              </option>
            )
          )}
        </select>
      </div>

      {loading ? (
        <LoadingState />
      ) : complaints.length === 0 ? (
        <EmptyState
          title="No complaints found"
          description="Try clearing filters or raise a new complaint."
        />
      ) : (
        <div className="space-y-2.5">
          {complaints.map((c) => (
            <Card key={c.id} className="transition hover:border-primary/35">
              <CardContent className="p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/complaints/${c.id}`} className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={c.status} />
                      <Badge variant="outline">
                        {COMPLAINT_CATEGORY_LABELS[c.category as keyof typeof COMPLAINT_CATEGORY_LABELS] ?? c.category}
                      </Badge>
                      {c.isPrivate && (
                        <Badge variant="secondary">
                          <Lock className="mr-1 h-3 w-3" /> Private
                        </Badge>
                      )}
                      {c.escalatedToAdminAt && (
                        <Badge variant="danger">
                          <AlertTriangle className="mr-1 h-3 w-3" /> Escalated (72h+)
                        </Badge>
                      )}
                      {!c.escalatedToAdminAt && c.escalatedToWardenAt && (
                        <Badge variant="warning">
                          <AlertTriangle className="mr-1 h-3 w-3" /> Escalated (24h+)
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm font-semibold leading-snug">{c.title}</p>
                    <p className="line-clamp-2 text-xs text-muted-foreground">
                      {c.description}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {c.hostelName} · {c.authorLabel} · {formatIstDateTime(c.createdAt)} IST
                    </p>
                  </Link>

                  <Button
                    type="button"
                    size="sm"
                    variant={c.myUpvoted ? "default" : "outline"}
                    disabled={c.isMine || c.isPrivate}
                    onClick={() => toggleUpvote(c.id)}
                    title={c.isMine ? "Cannot upvote your own complaint" : "Anonymous upvote"}
                    className="shrink-0 flex-col h-auto py-1.5 px-2.5 gap-0.5"
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    <span className="text-[11px] font-bold">{c.upvoteCount}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
