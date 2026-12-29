"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldAlert, Megaphone, FileText, Users, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { formatIstDateTime } from "@/lib/time";

export default function WardenPage() {
  const [loading, setLoading] = useState(true);
  const [sosAlerts, setSosAlerts] = useState<
    { id: string; studentName: string; hostelName: string; roomNo: string | null; status: string; locationText: string | null; trustedContacts: { id: string; name: string; phone: string; relation: string }[]; createdAt: string }[]
  >([]);
  const [outpasses, setOutpasses] = useState<
    { id: string; studentName: string; destination: string; reason: string; outAt: string; status: string; late: boolean }[]
  >([]);
  const [broadcasts, setBroadcasts] = useState<
    {
      id: string;
      title: string;
      message: string;
      active: boolean;
      ackCount: number;
      totalStudents?: number;
      safeList?: { id: string; name: string }[];
      needHelpList?: { id: string; name: string }[];
      nonResponders?: { id: string; name: string; hostelName: string | null }[];
    }[]
  >([]);
  const [bTitle, setBTitle] = useState("");
  const [bMsg, setBMsg] = useState("");
  const [bConfirm, setBConfirm] = useState(false);
  const [bError, setBError] = useState<string | null>(null);
  const [stoppingId, setStoppingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    try {
      const [sRes, oRes, bRes] = await Promise.all([
        fetch("/api/sos", { cache: "no-store" }),
        fetch("/api/outpass?status=PENDING_WARDEN", { cache: "no-store" }),
        fetch("/api/broadcasts", { cache: "no-store" }),
      ]);
      if (sRes.ok) setSosAlerts((await sRes.json()).alerts || []);
      if (oRes.ok) setOutpasses((await oRes.json()).outpasses || []);
      if (bRes.ok) setBroadcasts((await bRes.json()).broadcasts || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, []);

  const sosAction = async (id: string, toStatus: "ACKNOWLEDGED" | "RESOLVED") => {
    setError(null);
    try {
      const res = await fetch(`/api/sos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toStatus, note: toStatus === "RESOLVED" ? "Handled by warden" : "On the way" }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(d.error || "Could not update SOS alert.");
        return;
      }
      load();
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  };

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBError(null);
    setNotice(null);
    if (bTitle.trim().length < 2) {
      setBError("Broadcast title is required.");
      return;
    }
    if (bMsg.trim().length < 5) {
      setBError("Emergency message must be at least 5 characters.");
      return;
    }
    if (!bConfirm) {
      setBError("Check the confirmation box before sending an emergency broadcast.");
      return;
    }
    try {
      const res = await fetch("/api/broadcasts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: bTitle,
          message: bMsg,
          severity: "EMERGENCY",
          confirmed: bConfirm,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBError(d.error || "Could not send broadcast.");
        return setError(d.error || "Could not send broadcast.");
      }
      setBTitle("");
      setBMsg("");
      setBConfirm(false);
      setNotice("Emergency broadcast sent to all users.");
      load();
    } catch {
      setBError("Could not reach the server. Please try again.");
    }
  };

  const stopBroadcast = async (id: string, title: string) => {
    setError(null);
    setBError(null);
    setNotice(null);
    setStoppingId(id);
    try {
      const res = await fetch("/api/broadcasts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, active: false }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBError(d.error || "Could not stop broadcast.");
        return;
      }
      setNotice(`Emergency broadcast "${title}" stopped.`);
      load();
    } catch {
      setBError("Could not reach the server. Please try again.");
    } finally {
      setStoppingId(null);
    }
  };

  if (loading) return <LoadingState />;

  const activeSos = sosAlerts.filter((a) => a.status !== "RESOLVED");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Warden Work Queue</h1>
        <p className="text-xs text-muted-foreground">Live updates every 6s · Own hostel alerts &amp; approvals</p>
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Active SOS */}
      <Card className={activeSos.length > 0 ? "border-red-500 bg-red-500/5" : undefined}>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-5 w-5 text-red-600" />
            Active SOS Alerts ({activeSos.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {activeSos.length === 0 ? (
            <p className="text-xs text-muted-foreground">No active SOS alerts in your hostel.</p>
          ) : (
            activeSos.map((a) => (
              <div key={a.id} className="rounded-lg border border-red-500/40 bg-card p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={a.status} />
                    <span className="font-bold">{a.studentName}</span>
                    <span>({a.hostelName}{a.roomNo ? ` Rm ${a.roomNo}` : ""})</span>
                  </div>
                  <span>{formatIstDateTime(a.createdAt)} IST</span>
                </div>
                <p>Location: {a.locationText}</p>
                {a.trustedContacts.length > 0 && (
                  <div className="rounded bg-amber-500/10 p-2 space-y-1">
                    <p className="font-semibold">Trusted Contacts (visible only during active SOS):</p>
                    {a.trustedContacts.map((tc) => (
                      <p key={tc.id} className="flex items-center gap-1.5">
                        <Phone className="h-3 w-3" /> {tc.name} ({tc.relation}):{" "}
                        <a href={`tel:${tc.phone}`} className="font-mono underline">{tc.phone}</a>
                      </p>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  {a.status === "ACTIVE" && (
                    <Button size="sm" onClick={() => sosAction(a.id, "ACKNOWLEDGED")}>
                      Acknowledge
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => sosAction(a.id, "RESOLVED")}>
                    Mark Resolved
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Pending Outpasses */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-amber-text" />
              Outpasses Awaiting Approval ({outpasses.length})
            </CardTitle>
            <Link href="/outpass" className="text-xs text-amber-text hover:underline">All outpasses</Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          {outpasses.length === 0 ? (
            <p className="text-xs text-muted-foreground">Queue clear.</p>
          ) : (
            outpasses.map((o) => (
              <Link key={o.id} href={`/outpass/${o.id}`} className="block rounded-lg border p-3 text-xs hover:bg-accent/40">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{o.studentName} → {o.destination}</span>
                  <StatusBadge status={o.status} />
                </div>
                <p className="text-muted-foreground mt-0.5">{o.reason} · Out {formatIstDateTime(o.outAt)} IST</p>
              </Link>
            ))
          )}
        </CardContent>
      </Card>

      {/* Emergency Broadcast */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Megaphone className="h-4 w-4 text-red-600" />
            Emergency Broadcast
          </CardTitle>
          <CardDescription>Displays a full-width banner to every user with &quot;I&apos;m safe&quot; tracking.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form noValidate onSubmit={sendBroadcast} className="space-y-2">
            {bError && <ErrorBanner message={bError} />}
            <Input required placeholder="Broadcast title" value={bTitle} onChange={(e) => setBTitle(e.target.value)} />
            <Textarea required placeholder="Emergency message & instructions..." value={bMsg} onChange={(e) => setBMsg(e.target.value)} className="min-h-[64px]" />
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={bConfirm} onChange={(e) => setBConfirm(e.target.checked)} className="h-4 w-4" />
              I confirm this should broadcast to all campus users immediately.
            </label>
            <Button type="submit" variant="destructive" size="sm">
              Send Emergency Broadcast
            </Button>
          </form>

          {broadcasts.length > 0 && (
            <div className="space-y-2 border-t pt-2">
              {broadcasts.slice(0, 5).map((b) => (
                <div key={b.id} className="space-y-1.5 rounded-lg bg-muted/60 p-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <strong>{b.title}</strong>
                      <Badge variant={b.active ? "danger" : "outline"}>
                        {b.active ? "Active" : "Stopped"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">
                        <Users className="mr-1 h-3 w-3" /> {b.ackCount}/{b.totalStudents ?? "?"} replied
                      </Badge>
                      {b.active && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={stoppingId === b.id}
                          onClick={() => stopBroadcast(b.id, b.title)}
                          className="h-7 px-2 text-xs"
                        >
                          {stoppingId === b.id ? "Stopping…" : "Stop broadcast"}
                        </Button>
                      )}
                    </div>
                  </div>
                  {b.needHelpList && b.needHelpList.length > 0 && (
                    <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                      Needs help: {b.needHelpList.map((n) => n.name).join(", ")}
                    </p>
                  )}
                  {b.safeList && b.safeList.length > 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      Safe: {b.safeList.slice(0, 8).map((n) => n.name).join(", ")}
                      {b.safeList.length > 8 ? ` +${b.safeList.length - 8} more` : ""}
                    </p>
                  )}
                  {b.nonResponders && b.nonResponders.length > 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      No reply: {b.nonResponders.slice(0, 6).map((n) => n.name).join(", ")}
                      {b.nonResponders.length > 6 ? ` +${b.nonResponders.length - 6} more` : ""}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
