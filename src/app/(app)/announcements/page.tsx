"use client";

import { useEffect, useState } from "react";
import { Eye, Pin, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/states";
import { formatIstDateTime } from "@/lib/time";

interface AnnRow {
  id: string;
  title: string;
  body: string;
  scope: string;
  hostelName: string | null;
  messName: string | null;
  pinned: boolean;
  authorName: string;
  createdAt: string;
  read: boolean;
  readCount?: number;
  canPin?: boolean;
}

export default function AnnouncementsPage() {
  const [items, setItems] = useState<AnnRow[]>([]);
  const [role, setRole] = useState("STUDENT");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [scope, setScope] = useState<"ALL" | "HOSTEL" | "MESS">("ALL");
  const [pinned, setPinned] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hostels, setHostels] = useState<{ id: string; name: string }[]>([]);
  const [messes, setMesses] = useState<{ id: string; name: string }[]>([]);
  const [scopeHostelId, setScopeHostelId] = useState("");
  const [scopeMessId, setScopeMessId] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [meRes, aRes] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch("/api/announcements", { cache: "no-store" }),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setRole(me.user?.role ?? "STUDENT");
      }
      if (aRes.ok) {
        const data = await aRes.json();
        const list: AnnRow[] = data.announcements || [];
        if (data.hostels) setHostels(data.hostels);
        // Opening the list records every visible announcement as read.
        const unreadIds = new Set(list.filter((a) => !a.read).map((a) => a.id));
        unreadIds.forEach((aid) => {
          fetch(`/api/announcements/${aid}`, { method: "POST" }).catch(() => {});
        });
        setItems(
          list.map((a) => (unreadIds.has(a.id) ? { ...a, read: true } : a))
        );
      } else {
        setError("Could not load announcements. Please try again.");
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

  const canPost = role === "WARDEN" || role === "SECURITY" || role === "ADMIN";

  // Admin needs hostel/mess pickers for scoped posts
  useEffect(() => {
    if (role !== "ADMIN") return;
    fetch("/api/admin", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setHostels(d.hostels || []);
        setMesses(d.messes || []);
      })
      .catch(() => {});
  }, [role]);

  const effectiveScope = role === "WARDEN" ? "HOSTEL" : scope;

  const createAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (effectiveScope === "HOSTEL" && (role === "ADMIN" || role === "SECURITY") && !scopeHostelId) {
      setError("Please select a hostel for this announcement.");
      return;
    }
    if (effectiveScope === "MESS" && role === "ADMIN" && !scopeMessId) {
      setError("Please select a mess for this announcement.");
      return;
    }
    if (title.trim().length < 3) {
      setError("Title must be at least 3 characters.");
      return;
    }
    if (body.trim().length < 5) {
      setError("Details must be at least 5 characters.");
      return;
    }
    try {
      const res = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          body,
          scope: effectiveScope,
          pinned,
          hostelId: scopeHostelId || null,
          messId: scopeMessId || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not post announcement.");
        return;
      }
      setTitle("");
      setBody("");
      setPinned(false);
      setShowForm(false);
      await load();
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  };

  const togglePin = async (id: string, nextPinned: boolean) => {
    setError(null);
    try {
      const res = await fetch(`/api/announcements/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: nextPinned }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not update pin state.");
        return;
      }
      await load();
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  };

  const ordered = [...items].sort((a, b) => Number(b.pinned) - Number(a.pinned));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground lg:text-[48px]">
            Announcements
          </h1>
          <p className="text-sm text-muted-foreground">
            Pinned and official notices for campus, hostel and mess.
          </p>
        </div>
        {canPost && (
          <Button onClick={() => setShowForm((v) => !v)}>
            {showForm ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Close
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Post notice
              </>
            )}
          </Button>
        )}
      </div>

      {showForm && canPost && (
        <section className="space-y-4 rounded-xl border border-amber-text/60 bg-panel p-5 dark:border-amber/60">
          <h2 className="font-display text-2xl font-bold text-foreground">
            Post announcement
          </h2>
          {error && <ErrorBanner message={error} />}
          <form noValidate onSubmit={createAnn} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ann-scope">Scope</Label>
                <select
                  id="ann-scope"
                  value={scope}
                  onChange={(e) => setScope(e.target.value as "ALL" | "HOSTEL" | "MESS")}
                  className="flex min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 text-sm text-foreground"
                >
                  {(role === "ADMIN" || role === "SECURITY") && <option value="ALL">All residents</option>}
                  <option value="HOSTEL">{role === "WARDEN" ? "My hostel" : "Hostel"}</option>
                  {role === "ADMIN" && <option value="MESS">Mess</option>}
                </select>
                {role === "WARDEN" && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Wardens can only post to their own hostel.
                  </p>
                )}
                {role === "SECURITY" && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Security can post campus-wide or hostel announcements.
                  </p>
                )}
              </div>
              {effectiveScope === "HOSTEL" && (role === "ADMIN" || role === "SECURITY") && (
                <div className="space-y-1.5">
                  <Label htmlFor="ann-hostel">Hostel</Label>
                  <select
                    id="ann-hostel"
                    required
                    value={scopeHostelId}
                    onChange={(e) => setScopeHostelId(e.target.value)}
                    className="flex min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 text-sm text-foreground"
                  >
                    <option value="">Select hostel…</option>
                    {hostels.map((h) => (
                      <option key={h.id} value={h.id}>{h.name}</option>
                    ))}
                  </select>
                </div>
              )}
              {effectiveScope === "MESS" && role === "ADMIN" && (
                <div className="space-y-1.5">
                  <Label htmlFor="ann-mess">Mess</Label>
                  <select
                    id="ann-mess"
                    required
                    value={scopeMessId}
                    onChange={(e) => setScopeMessId(e.target.value)}
                    className="flex min-h-[44px] w-full rounded-lg border border-border-strong bg-background px-3.5 text-sm text-foreground"
                  >
                    <option value="">Select mess…</option>
                    {messes.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 self-end pb-1 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                  className="h-4 w-4 accent-amber"
                />
                Pin to top
              </label>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ann-title">Title</Label>
              <Input
                id="ann-title"
                required
                placeholder="Announcement title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ann-body">Details</Label>
              <Textarea
                id="ann-body"
                required
                placeholder="Details…"
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
            </div>
            <Button type="submit">Publish notice</Button>
          </form>
        </section>
      )}

      {!showForm && error && <ErrorBanner message={error} />}

      {loading ? (
        <LoadingState label="Loading announcements…" />
      ) : ordered.length === 0 ? (
        <EmptyState
          title="No announcements yet"
          description="Official notices from your warden, mess and campus will appear here."
        />
      ) : (
        <div className="divide-y divide-border border-y border-border">
          {ordered.map((a) => {
            const scopeLabel =
              a.scope === "ALL"
                ? "Campus-wide"
                : a.scope === "HOSTEL"
                ? a.hostelName ?? "Hostel"
                : a.messName ?? "Mess";

            return (
              <article key={a.id} className="space-y-3 py-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    {!a.read ? (
                      <span
                        aria-label="Unread"
                        className="mt-1.5 h-3.5 w-2.5 shrink-0 rounded-[2px] border border-amber-text bg-amber dark:border-transparent"
                      />
                    ) : (
                      <span aria-hidden="true" className="mt-1.5 h-3.5 w-2.5 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        {a.pinned && (
                          <span className="inline-flex items-center gap-1 font-semibold text-rust-text">
                            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                            Pinned
                          </span>
                        )}
                        <span className="text-muted-foreground">{scopeLabel}</span>
                        {!a.read && (
                          <span className="font-semibold text-amber-text">Unread</span>
                        )}
                      </div>
                      <h2
                        className={`text-lg leading-snug text-foreground ${
                          !a.read ? "font-bold" : "font-medium"
                        }`}
                      >
                        {a.title}
                      </h2>
                      <p className="max-w-3xl whitespace-pre-wrap text-base leading-relaxed text-muted-foreground">
                        {a.body}
                      </p>
                      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>
                          {a.authorName} · {formatIstDateTime(a.createdAt)} IST
                        </span>
                        {typeof a.readCount === "number" && (
                          <span className="inline-flex items-center gap-1">
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            {a.readCount} read
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {a.canPin && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => togglePin(a.id, !a.pinned)}
                      >
                        <Pin className="h-4 w-4" aria-hidden="true" />
                        {a.pinned ? "Unpin" : "Pin"}
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
