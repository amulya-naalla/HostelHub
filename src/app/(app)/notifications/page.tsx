"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    setItems((prev) => prev.map((n) => ({ ...n, readAt: new Date().toISOString() })));
  };

  const enablePush = async () => {
    setPushStatus("Requesting permission...");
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
      setPushStatus("Web push enabled on this device!");
    } catch {
      setPushStatus("Could not enable web push on this device.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Notifications</h1>
          <p className="text-xs text-muted-foreground">Alerts, updates, and reminders</p>
        </div>
        <Button size="sm" variant="outline" onClick={markAllRead}>
          <CheckCheck className="h-4 w-4" /> Mark all read
        </Button>
      </div>

      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2 text-xs">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="font-medium">Browser Push Alerts</p>
              <p className="text-muted-foreground">
                On iPhone/iPad, add HostelHub to your Home Screen first to receive push alerts.
              </p>
              {pushStatus && <p className="mt-1 font-medium text-primary">{pushStatus}</p>}
            </div>
          </div>
          <Button size="sm" onClick={enablePush} className="shrink-0">
            <Bell className="h-4 w-4" /> Enable push
          </Button>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState title="No notifications yet" description="Updates from your requests will appear here." />
      ) : (
        <div className="space-y-2">
          {items.map((n) => {
            const content = (
              <Card
                className={
                  !n.readAt ? "border-primary/40 bg-primary/5" : undefined
                }
              >
                <CardContent className="p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{n.title}</span>
                        {n.priority === "URGENT" && <Badge variant="danger">Urgent</Badge>}
                        {n.priority === "HIGH" && <Badge variant="warning">High</Badge>}
                        {!n.readAt && (
                          <span className="h-2 w-2 rounded-full bg-primary" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{n.body}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatIstDateTime(n.createdAt)} IST
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
            return n.link ? (
              <Link key={n.id} href={n.link} className="block">
                {content}
              </Link>
            ) : (
              <div key={n.id}>{content}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
