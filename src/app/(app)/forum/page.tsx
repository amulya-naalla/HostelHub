"use client";

import { useEffect, useState } from "react";
import { Send, Flag, EyeOff, Eye, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/states";
import { FORUM_TOPICS, FORUM_TOPIC_LABELS, type ForumTopic } from "@/lib/constants";
import { formatIstTime } from "@/lib/time";

interface Msg {
  id: string;
  topic: string;
  body: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  hiddenAt: string | null;
  hiddenReason: string | null;
  reportCount: number;
  myReported: boolean;
  createdAt: string;
}

export default function ForumPage() {
  const [topic, setTopic] = useState<ForumTopic>("GENERAL");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [role, setRole] = useState("STUDENT");
  const [userId, setUserId] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async (t = topic) => {
    try {
      const res = await fetch(`/api/forum?topic=${encodeURIComponent(t)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setRole(d.user?.role ?? "STUDENT");
        setUserId(d.user?.id ?? "");
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load(topic);
    const timer = setInterval(() => load(topic), 5000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim()) return;
    setError(null);
    const res = await fetch("/api/forum", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topic, body }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not send message");
      return;
    }
    setBody("");
    await load(topic);
  };

  const report = async (id: string) => {
    await fetch(`/api/forum/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "Flagged in hostel forum" }),
    });
    await load(topic);
  };

  const moderate = async (id: string, action: "hide" | "unhide" | "muteAuthor") => {
    await fetch(`/api/forum/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, reason: "Moderation action" }),
    });
    await load(topic);
  };

  const isMod = role === "WARDEN" || role === "ADMIN";

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Hostel Forum</h1>
        <p className="text-xs text-muted-foreground">
          Names visible · 500-char max · 5 msgs / 30s · 3 reports auto-hide for warden review
        </p>
      </div>

      <div className="flex gap-1.5">
        {FORUM_TOPICS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTopic(t)}
            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              topic === t
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card hover:bg-accent"
            }`}
          >
            {FORUM_TOPIC_LABELS[t]}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} />}

      <Card>
        <CardContent className="space-y-3 p-3">
          {loading ? (
            <LoadingState />
          ) : messages.length === 0 ? (
            <EmptyState title="No messages yet" description="Start the conversation in your hostel." />
          ) : (
            <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-1">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg border p-2.5 text-xs ${
                    m.hiddenAt ? "border-red-500/40 bg-red-500/5 opacity-80" : "bg-card"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold">{m.authorName}</span>
                      {m.authorRole !== "STUDENT" && (
                        <Badge variant="outline">{m.authorRole}</Badge>
                      )}
                      {m.hiddenAt && <Badge variant="danger">Hidden</Badge>}
                      <span className="text-[11px] text-muted-foreground">
                        {formatIstTime(m.createdAt)} IST
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {m.authorId !== userId && !m.myReported && (
                        <button
                          type="button"
                          onClick={() => report(m.id)}
                          title="Report message"
                          className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-red-600"
                        >
                          <Flag className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {isMod && (
                        <>
                          <button
                            type="button"
                            onClick={() => moderate(m.id, m.hiddenAt ? "unhide" : "hide")}
                            title={m.hiddenAt ? "Unhide" : "Hide"}
                            className="rounded p-1 text-muted-foreground hover:bg-accent"
                          >
                            {m.hiddenAt ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => moderate(m.id, "muteAuthor")}
                            title="Mute user 24h"
                            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-red-600"
                          >
                            <VolumeX className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-sm">{m.body}</p>
                  {m.reportCount > 0 && isMod && (
                    <p className="mt-1 text-[10px] text-amber-600">
                      Reports: {m.reportCount} {m.hiddenReason ? `· ${m.hiddenReason}` : ""}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          <form onSubmit={send} className="flex gap-2 pt-2 border-t">
            <Input
              maxLength={500}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={`Message #${FORUM_TOPIC_LABELS[topic]} (${body.length}/500)`}
            />
            <Button type="submit" size="icon">
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
