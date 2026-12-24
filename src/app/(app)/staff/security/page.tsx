"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { QrCode, ShieldAlert, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LoadingState, StatusBadge } from "@/components/ui/states";
import { formatIstDateTime } from "@/lib/time";

export default function SecurityPage() {
  const [loading, setLoading] = useState(true);
  const [sosAlerts, setSosAlerts] = useState<
    { id: string; studentName: string; hostelName: string; roomNo: string | null; status: string; locationText: string | null; escalatedAt: string | null; trustedContacts: { id: string; name: string; phone: string; relation: string }[]; createdAt: string }[]
  >([]);
  const [nightReqs, setNightReqs] = useState<
    { id: string; type: string; location: string; status: string; requestedFor: string; student?: { name: string } }[]
  >([]);
  const [outNow, setOutNow] = useState<
    { id: string; studentName: string; hostelName: string; destination: string; expectedInAt: string; late: boolean }[]
  >([]);

  const load = async () => {
    try {
      const [sRes, nRes, oRes] = await Promise.all([
        fetch("/api/sos", { cache: "no-store" }),
        fetch("/api/safety/night-requests", { cache: "no-store" }),
        fetch("/api/outpass?status=OUT", { cache: "no-store" }),
      ]);
      if (sRes.ok) setSosAlerts((await sRes.json()).alerts || []);
      if (nRes.ok) setNightReqs((await nRes.json()).requests || []);
      if (oRes.ok) setOutNow((await oRes.json()).outpasses || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  if (loading) return <LoadingState />;

  const activeSos = sosAlerts.filter((a) => a.status !== "RESOLVED");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Security Desk</h1>
          <p className="text-xs text-muted-foreground">Live updates every 5s</p>
        </div>
        <Button asChild size="sm">
          <Link href="/staff/security/scan">
            <QrCode className="h-4 w-4" /> Scan Gate Pass
          </Link>
        </Button>
      </div>

      {/* SOS */}
      <Card className={activeSos.length > 0 ? "border-red-500 bg-red-500/5" : undefined}>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-5 w-5 text-red-600" />
            Active SOS ({activeSos.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {activeSos.length === 0 ? (
            <p className="text-xs text-muted-foreground">No active SOS alerts.</p>
          ) : (
            activeSos.map((a) => (
              <div key={a.id} className="rounded-lg border border-red-500/40 bg-card p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={a.status} />
                    {a.escalatedAt && <Badge variant="danger">Escalated (2m+)</Badge>}
                    <strong>{a.studentName}</strong>
                  </div>
                  <span>{formatIstDateTime(a.createdAt)} IST</span>
                </div>
                <p>
                  {a.hostelName} {a.roomNo ? `Rm ${a.roomNo}` : ""} · Location: {a.locationText}
                </p>
                {a.trustedContacts.length > 0 && (
                  <div className="rounded bg-amber-500/10 p-2 space-y-1">
                    {a.trustedContacts.map((tc) => (
                      <p key={tc.id} className="flex items-center gap-1.5">
                        <Phone className="h-3 w-3" /> {tc.name}:{" "}
                        <a href={`tel:${tc.phone}`} className="font-mono underline">{tc.phone}</a>
                      </p>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  {a.status === "ACTIVE" && (
                    <Button
                      size="sm"
                      onClick={async () => {
                        await fetch(`/api/sos/${a.id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ toStatus: "ACKNOWLEDGED", note: "Security responding" }),
                        });
                        load();
                      }}
                    >
                      Acknowledge
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await fetch(`/api/sos/${a.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ toStatus: "RESOLVED", note: "Resolved by security" }),
                      });
                      load();
                    }}
                  >
                    Resolve
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Currently Out */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Students Currently Out ({outNow.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {outNow.length === 0 ? (
            <p className="text-xs text-muted-foreground">No students currently signed out.</p>
          ) : (
            outNow.map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded-lg border p-2.5 text-xs">
                <div>
                  <span className="font-semibold">{o.studentName}</span> ({o.hostelName}) → {o.destination}
                  <p className="text-muted-foreground">Back by: {formatIstDateTime(o.expectedInAt)} IST</p>
                </div>
                {o.late && <Badge variant="danger">LATE</Badge>}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Night Requests */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Night Requests ({nightReqs.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {nightReqs.slice(0, 6).map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-xs">
              <div>
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={r.status} />
                  <strong>{r.type}</strong>
                </div>
                <p className="text-muted-foreground">
                  {r.student?.name} · {r.location} · {formatIstDateTime(r.requestedFor)} IST
                </p>
              </div>
              <div className="flex gap-1">
                {r.status === "REQUESTED" && (
                  <Button
                    size="sm"
                    onClick={async () => {
                      await fetch("/api/safety/night-requests", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ id: r.id, toStatus: "ACCEPTED" }),
                      });
                      load();
                    }}
                  >
                    Accept
                  </Button>
                )}
                {r.status === "ACCEPTED" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await fetch("/api/safety/night-requests", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ id: r.id, toStatus: "COMPLETED" }),
                      });
                      load();
                    }}
                  >
                    Done
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
