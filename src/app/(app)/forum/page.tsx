"use client";

import { useEffect, useState } from "react";
import { Eye, EyeOff, Flag, Send, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const [sending, setSending] = useState(false);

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
    setError(null);
    if (!body.trim()) {
      setError("Enter a message before sending.");
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/forum", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, body }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not send message.");
        return;
      }
      setBody("");
      await load(topic);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const report = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/forum/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Flagged in hostel forum" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not report message.");
        return;
      }
      await load(topic);
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  };

  const moderate = async (id: string, action: "hide" | "unhide" | "muteAuthor") => {
    setError(null);
    try {
      const res = await fetch(`/api/forum/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason: "Moderation action" }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Moderation action failed.");
        return;
      }
      await load(topic);
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  };

  const isMod = role === "ADMIN";

  return (
    <div className="space-y-6 pb-28 lg:pb-24">
      <div className="space-y-1">
        <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground lg:text-[48px]">
          Hostel forum
        </h1>
        <p className="text-sm text-muted-foreground">
          Names visible · 500-char limit · 5 messages per 30s · 3 reports auto-hide for admin review.
        </p>
      </div>

      {/* Topic tabs (filters inside one feature) */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Forum topics">
        {FORUM_TOPICS.map((t) => {
          const active = topic === t;
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTopic(t)}
              className={`min-h-[44px] rounded-lg border px-4 text-sm transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber ${
                active
                  ? "border-foreground bg-raised font-semibold text-foreground"
                  : "border-border bg-panel font-medium text-muted-foreground hover:text-foreground"
              }`}
            >
              {FORUM_TOPIC_LABELS[t]}
            </button>
          );
        })}
      </div>

      {error && <ErrorBanner message={error} />}

      {loading ? (
        <LoadingState label="Loading messages…" />
      ) : messages.length === 0 ? (
        <EmptyState
          title="No messages yet"
          description={`Post the first message in ${FORUM_TOPIC_LABELS[topic]} below.`}
        />
      ) : (
        <div className="divide-y divide-border border-y border-border">
          {messages.map((m) => (
            <article
              key={m.id}
              className={`py-4 ${m.hiddenAt ? "opacity-75" : ""}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-sm">
                    <span className="font-semibold text-foreground">{m.authorName}</span>
                    {m.authorRole !== "STUDENT" && (
                      <span className="text-xs font-semibold text-rust-text">
                        {m.authorRole}
                      </span>
                    )}
                    {m.hiddenAt && (
                      <span className="text-xs font-semibold text-sos">Hidden</span>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {formatIstTime(m.createdAt)} IST
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-base leading-relaxed text-foreground">
                    {m.body}
                  </p>
                  {m.myReported && (
                    <p className="text-xs text-muted-foreground">Reported by you.</p>
                  )}
                  {m.reportCount > 0 && isMod && (
                    <p className="text-xs text-amber-text">
                      Reports: {m.reportCount}
                      {m.hiddenReason ? ` · ${m.hiddenReason}` : ""}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {m.authorId !== userId && !m.myReported && (
                    <button
                      type="button"
                      onClick={() => report(m.id)}
                      aria-label={`Report message from ${m.authorName}`}
                      title="Report message"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-transparent text-muted-foreground hover:border-border-strong hover:bg-raised hover:text-sos"
                    >
                      <Flag className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                  {isMod && (
                    <>
                      <button
                        type="button"
                        onClick={() => moderate(m.id, m.hiddenAt ? "unhide" : "hide")}
                        aria-label={m.hiddenAt ? "Unhide message" : "Hide message"}
                        title={m.hiddenAt ? "Unhide" : "Hide"}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-raised hover:text-foreground"
                      >
                        {m.hiddenAt ? (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => moderate(m.id, "muteAuthor")}
                        aria-label={`Mute ${m.authorName} for 24h`}
                        title="Mute user 24h"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-raised hover:text-sos"
                      >
                        <VolumeX className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Composer fixed to bottom (above bottom nav bar on phones) — students only */}
      {role === "STUDENT" && (
      <div className="fixed inset-x-0 bottom-[57px] z-20 border-t border-border bg-background/95 px-4 py-3 backdrop-blur-sm lg:bottom-0 lg:px-12">
        <form
          noValidate
          onSubmit={send}
          className="mx-auto flex w-full max-w-[1440px] items-center gap-2"
        >
          <div className="relative min-w-0 flex-1">
            <label htmlFor="forum-message" className="sr-only">
              Message in {FORUM_TOPIC_LABELS[topic]}
            </label>
            <Input
              id="forum-message"
              maxLength={500}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={`Message ${FORUM_TOPIC_LABELS[topic]}`}
              className="pr-20"
            />
            <span
              aria-live="polite"
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-foreground"
            >
              {body.length}/500
            </span>
          </div>
          <Button
            type="submit"
            disabled={sending}
            aria-label="Send message"
            className="shrink-0"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Send</span>
          </Button>
        </form>
      </div>
      )}
    </div>
  );
}
