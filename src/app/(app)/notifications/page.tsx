"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { formatIstDateTime } from "@/lib/time";

interface Notif {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  priority: string;
  readAt: string | null;
  createdAt: string;
}

export default function NotificationsPage() {
  const [items, setItems] = useState<Notif[]>([]);
  const [loading, setLoading] = useState(true);
  const [pushStatus, setPushStatus] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setItems(data.notifications || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    setItems((prev) =>
      prev.map((n) =>
        n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n
      )
    );
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [id] }),
    });
  };

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    setItems((prev) => prev.map((n) => ({ ...n, readAt: new Date().toISOString() })));
  };

  const enablePush = async () => {
    setPushStatus("Requesting permission…");
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        setPushStatus("Push notifications are not supported in this browser.");
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPushStatus("Notification permission denied.");
        return;
      }
      const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!vapidKey) {
        setPushStatus(
          "In-app notifications active. Add VAPID keys in .env to enable browser web push."
        );
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: vapidKey,
      });
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      setPushStatus("Web push enabled on this device.");
    } catch {
      setPushStatus("Could not enable web push on this device.");
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground lg:text-[48px]">
            Alerts
          </h1>
          <p className="text-sm text-muted-foreground">
            Updates, escalations and reminders for your hostel account.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={markAllRead}>
          <CheckCheck className="h-4 w-4" aria-hidden="true" />
          Mark all read
        </Button>
      </div>

      <section className="flex flex-col gap-3 rounded-xl border border-border bg-panel p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1 text-sm">
          <p className="font-semibold text-foreground">Browser push alerts</p>
          <p className="text-muted-foreground">
            On iPhone or iPad, add HostelHub to your Home Screen first to receive push alerts.
          </p>
          {pushStatus && (
            <p className="font-medium text-amber-text">{pushStatus}</p>
          )}
        </div>
        <Button size="sm" variant="outline" onClick={enablePush} className="shrink-0">
          <Bell className="h-4 w-4" aria-hidden="true" />
          Enable push
        </Button>
      </section>

      {loading ? (
        <LoadingState label="Loading alerts…" />
      ) : items.length === 0 ? (
        <EmptyState
          title="No alerts yet"
          description="Updates from your complaints, outpasses, bookings and laundry will appear here."
        />
      ) : (
        <div className="divide-y divide-border border-y border-border">
          {items.map((n) => {
            const inner = (
              <div className="flex items-start gap-3 py-4">
                {!n.readAt ? (
                  <span
                    aria-label="Unread"
                    className="mt-1.5 h-3.5 w-2.5 shrink-0 rounded-[2px] border border-amber-text bg-amber dark:border-transparent"
                  />
                ) : (
                  <span aria-hidden="true" className="mt-1.5 h-3.5 w-2.5 shrink-0" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-base text-foreground ${
                        !n.readAt ? "font-bold" : "font-medium"
                      }`}
                    >
                      {n.title}
                    </span>
                    {n.priority === "URGENT" && (
                      <span className="text-xs font-semibold text-sos">Urgent</span>
                    )}
                    {n.priority === "HIGH" && (
                      <span className="text-xs font-semibold text-amber-text">High</span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">{n.body}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatIstDateTime(n.createdAt)} IST
                  </p>
                </div>
              </div>
            );

            return n.link ? (
              <Link
                key={n.id}
                href={n.link}
                onClick={() => {
                  if (!n.readAt) void markRead(n.id);
                }}
                className="block transition-colors hover:bg-panel/60 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-3px] focus-visible:outline-amber"
              >
                {inner}
              </Link>
            ) : (
              <div
                key={n.id}
                role={n.readAt ? undefined : "button"}
                tabIndex={n.readAt ? undefined : 0}
                onClick={() => {
                  if (!n.readAt) void markRead(n.id);
                }}
                onKeyDown={(e) => {
                  if (!n.readAt && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    void markRead(n.id);
                  }
                }}
                className={!n.readAt ? "cursor-pointer" : undefined}
              >
                {inner}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
