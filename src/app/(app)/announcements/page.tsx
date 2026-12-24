"use client";

import { useEffect, useState } from "react";
import { Megaphone, Pin, Plus, Check, Eye, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
        setItems(data.announcements || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const canPost = role === "WARDEN" || role === "ADMIN";

  const createAnn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, body, scope, pinned }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not post announcement");
      return;
    }
    setTitle("");
    setBody("");
    setPinned(false);
    setShowForm(false);
    await load();
  };

  const markRead = async (id: string) => {
    await fetch(`/api/announcements/${id}`, { method: "POST" });
    setItems((prev) => prev.map((a) => (a.id === id ? { ...a, read: true } : a)));
  };

  const togglePin = async (id: string, nextPinned: boolean) => {
    await fetch(`/api/announcements/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pinned: nextPinned }),
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Announcements</h1>
          <p className="text-xs text-muted-foreground">Official notices for campus, hostel, and mess</p>
        </div>
        {canPost && (
          <Button size="sm" onClick={() => setShowForm((v) => !v)}>
            {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {showForm ? "Close" : "Post"}
          </Button>
        )}
      </div>

      {showForm && canPost && (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="text-base">Post Announcement</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {error && <ErrorBanner message={error} />}
            <form onSubmit={createAnn} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Scope</Label>
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value as "ALL" | "HOSTEL" | "MESS")}
                    className="flex h-10 w-full rounded-lg border bg-card px-3 text-sm"
                  >
                    <option value="ALL">All residents</option>
                    <option value="HOSTEL">My Hostel</option>
                    <option value="MESS">Mess</option>
                  </select>
                </div>
                <label className="flex items-end gap-2 pb-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pinned}
                    onChange={(e) => setPinned(e.target.checked)}
                    className="h-4 w-4"
                  />
                  Pin to top
                </label>
              </div>
              <Input
                required
                placeholder="Announcement title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Textarea
                required
                placeholder="Details..."
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              <Button type="submit">Publish Notice</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="No announcements" description="Notices will appear here." />
      ) : (
        <div className="space-y-3">
          {items.map((a) => (
            <Card key={a.id} className={!a.read ? "border-primary/40" : undefined}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {a.pinned && (
                      <Badge variant="warning">
                        <Pin className="mr-1 h-3 w-3" /> Pinned
                      </Badge>
                    )}
                    <Badge variant="outline">
                      {a.scope === "ALL"
                        ? "Campus-wide"
                        : a.scope === "HOSTEL"
                        ? a.hostelName ?? "Hostel"
                        : a.messName ?? "Mess"}
                    </Badge>
                    {!a.read && <Badge variant="default">New</Badge>}
                  </div>
                  <div className="flex items-center gap-1">
                    {canPost && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => togglePin(a.id, !a.pinned)}
                        className="h-7 px-2 text-xs"
                      >
                        <Pin className="h-3.5 w-3.5" />
                        {a.pinned ? "Unpin" : "Pin"}
                      </Button>
                    )}
                    {!a.read && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => markRead(a.id)}
                        className="h-7 px-2 text-xs"
                      >
                        <Check className="h-3.5 w-3.5" /> Mark read
                      </Button>
                    )}
                  </div>
                </div>
                <CardTitle className="mt-1 flex items-center gap-2 text-base">
                  <Megaphone className="h-4 w-4 text-primary shrink-0" />
                  {a.title}
                </CardTitle>
                <CardDescription>
                  {a.authorName} · {formatIstDateTime(a.createdAt)} IST
                  {typeof a.readCount === "number" && (
                    <span className="ml-2 inline-flex items-center gap-1">
                      <Eye className="h-3 w-3" /> {a.readCount} read
                    </span>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{a.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
