"use client";

import { useEffect, useState } from "react";
import { Trash2, UserPlus, ShieldAlert, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { SosHoldButton } from "@/components/sos-button";
import { QrCodeDisplay } from "@/components/qr-code-display";
import { formatIstDateTime } from "@/lib/time";

export default function SafetyPage() {
  const [role, setRole] = useState("STUDENT");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<{ id: string; name: string; phone: string; relation: string }[]>([]);
  const [nightReqs, setNightReqs] = useState<
    { id: string; type: string; location: string; requestedFor: string; note: string | null; status: string; student?: { name: string } }[]
  >([]);
  const [visitors, setVisitors] = useState<
    { id: string; visitorName: string; visitorPhone: string; relation: string; purpose: string; expectedAt: string; status: string; initiatedBy: string; qrToken: string | null; studentName: string }[]
  >([]);
  const [incidents, setIncidents] = useState<
    { id: string; title: string; description: string; location: string; status: string; createdAt: string; reporter?: { name: string } }[]
  >([]);

  // Forms
  const [tcName, setTcName] = useState("");
  const [tcPhone, setTcPhone] = useState("");
  const [tcRel, setTcRel] = useState("");

  const [nrType, setNrType] = useState("Escort walk");
  const [nrLoc, setNrLoc] = useState("");
  const [nrTime, setNrTime] = useState("");
  const [nrNote, setNrNote] = useState("");

  const [vName, setVName] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vRel, setVRel] = useState("");
  const [vPurpose, setVPurpose] = useState("");
  const [vTime, setVTime] = useState("");
  const [vStudent, setVStudent] = useState("");

  const [iTitle, setITitle] = useState("");
  const [iLoc, setILoc] = useState("");
  const [iDesc, setIDesc] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [meRes, tcRes, nrRes, vRes, iRes] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch("/api/safety/trusted-contacts", { cache: "no-store" }),
        fetch("/api/safety/night-requests", { cache: "no-store" }),
        fetch("/api/safety/visitors", { cache: "no-store" }),
        fetch("/api/safety/incidents", { cache: "no-store" }),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setRole(me.user?.role ?? "STUDENT");
      }
      if (tcRes.ok) setContacts((await tcRes.json()).contacts || []);
      if (nrRes.ok) setNightReqs((await nrRes.json()).requests || []);
      if (vRes.ok) setVisitors((await vRes.json()).visitors || []);
      if (iRes.ok) setIncidents((await iRes.json()).incidents || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/safety/trusted-contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: tcName, phone: tcPhone, relation: tcRel }),
    });
    const d = await res.json();
    if (!res.ok) return setError(d.error);
    setTcName("");
    setTcPhone("");
    setTcRel("");
    load();
  };

  const addNightReq = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/safety/night-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: nrType, location: nrLoc, requestedFor: nrTime, note: nrNote }),
    });
    const d = await res.json();
    if (!res.ok) return setError(d.error);
    setNrLoc("");
    setNrNote("");
    load();
  };

  const addVisitor = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/safety/visitors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitorName: vName,
        visitorPhone: vPhone,
        relation: vRel,
        purpose: vPurpose,
        expectedAt: vTime,
        studentEmailOrRoll: vStudent || undefined,
      }),
    });
    const d = await res.json();
    if (!res.ok) return setError(d.error);
    setVName("");
    setVPhone("");
    setVRel("");
    setVPurpose("");
    setVStudent("");
    load();
  };

  const addIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/safety/incidents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: iTitle, location: iLoc, description: iDesc }),
    });
    const d = await res.json();
    if (!res.ok) return setError(d.error);
    setITitle("");
    setILoc("");
    setIDesc("");
    load();
  };

  const visitorAction = async (id: string, action: string) => {
    setError(null);
    const res = await fetch(`/api/safety/visitors/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, note: action === "reject" ? "Declined" : undefined }),
    });
    const d = await res.json();
    if (!res.ok) return setError(d.error);
    load();
  };

  if (loading) return <LoadingState />;

  const isStaff = ["WARDEN", "SECURITY", "ADMIN"].includes(role);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight">
          <ShieldAlert className="h-5 w-5 text-red-600" /> Safety Center
        </h1>
        <p className="text-xs text-muted-foreground">
          Emergency SOS, trusted contacts, night security, visitors &amp; incident reports
        </p>
      </div>

      {error && <ErrorBanner message={error} />}

      <SosHoldButton emergencyPhone="112" />

      {/* Trusted Contacts */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Trusted Contacts ({contacts.length}/3)</CardTitle>
          <CardDescription>
            Shown to your warden and security ONLY while you have an active SOS alert.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {contacts.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-lg border p-2.5 text-xs">
              <div>
                <p className="font-semibold">{c.name} ({c.relation})</p>
                <p className="text-muted-foreground font-mono">{c.phone}</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await fetch(`/api/safety/trusted-contacts?id=${c.id}`, { method: "DELETE" });
                  load();
                }}
                className="text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          {contacts.length < 3 && (
            <form onSubmit={addContact} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <Input required placeholder="Name" value={tcName} onChange={(e) => setTcName(e.target.value)} className="h-9 text-xs" />
              <Input required placeholder="Phone" value={tcPhone} onChange={(e) => setTcPhone(e.target.value)} className="h-9 text-xs" />
              <Input required placeholder="Relation" value={tcRel} onChange={(e) => setTcRel(e.target.value)} className="h-9 text-xs" />
              <Button type="submit" size="sm">
                <UserPlus className="h-4 w-4" /> Add
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Visitors */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Visitor Approvals</CardTitle>
          <CardDescription>
            Pre-request a visitor pass or confirm an unannounced visitor logged by security.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form onSubmit={addVisitor} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(role === "SECURITY" || role === "ADMIN") && (
              <Input
                placeholder="Student email or roll no (for unannounced)"
                value={vStudent}
                onChange={(e) => setVStudent(e.target.value)}
                className="h-9 text-xs sm:col-span-2"
              />
            )}
            <Input required placeholder="Visitor name" value={vName} onChange={(e) => setVName(e.target.value)} className="h-9 text-xs" />
            <Input required placeholder="Visitor phone" value={vPhone} onChange={(e) => setVPhone(e.target.value)} className="h-9 text-xs" />
            <Input required placeholder="Relation" value={vRel} onChange={(e) => setVRel(e.target.value)} className="h-9 text-xs" />
            <Input required placeholder="Purpose" value={vPurpose} onChange={(e) => setVPurpose(e.target.value)} className="h-9 text-xs" />
            <Input required type="datetime-local" value={vTime} onChange={(e) => setVTime(e.target.value)} className="h-9 text-xs" />
            <Button type="submit" size="sm">Request Visitor Pass</Button>
          </form>

          {visitors.map((v) => (
            <div key={v.id} className="space-y-2 rounded-lg border p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={v.status} />
                  <span className="font-semibold">{v.visitorName}</span>
                  {v.initiatedBy === "SECURITY" && <Badge variant="warning">Unannounced</Badge>}
                </div>
                <span className="text-muted-foreground">{formatIstDateTime(v.expectedAt)} IST</span>
              </div>
              <p className="text-muted-foreground">
                For {v.studentName} · {v.relation} · {v.purpose} · {v.visitorPhone}
              </p>
              <div className="flex flex-wrap gap-2">
                {role === "STUDENT" && v.status === "AWAITING_STUDENT" && (
                  <>
                    <Button size="sm" onClick={() => visitorAction(v.id, "studentConfirm")}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirm visitor
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => visitorAction(v.id, "reject")}>
                      Decline
                    </Button>
                  </>
                )}
                {(role === "WARDEN" || role === "ADMIN") && v.status === "PENDING_WARDEN" && (
                  <>
                    <Button size="sm" onClick={() => visitorAction(v.id, "approve")}>Approve</Button>
                    <Button size="sm" variant="destructive" onClick={() => visitorAction(v.id, "reject")}>Reject</Button>
                  </>
                )}
                {(role === "SECURITY" || role === "ADMIN") && v.status === "APPROVED" && (
                  <Button size="sm" onClick={() => visitorAction(v.id, "scanIn")}>Check IN</Button>
                )}
                {(role === "SECURITY" || role === "ADMIN") && v.status === "IN" && (
                  <Button size="sm" onClick={() => visitorAction(v.id, "scanOut")}>Check OUT</Button>
                )}
              </div>
              {v.qrToken && ["APPROVED", "IN"].includes(v.status) && (
                <div className="pt-2">
                  <QrCodeDisplay value={v.qrToken} size={140} label="Visitor Pass QR" />
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Night Security Requests */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Night Security Requests</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {role === "STUDENT" && (
            <form onSubmit={addNightReq} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input required placeholder="Type (e.g., Escort walk)" value={nrType} onChange={(e) => setNrType(e.target.value)} className="h-9 text-xs" />
              <Input required placeholder="Location" value={nrLoc} onChange={(e) => setNrLoc(e.target.value)} className="h-9 text-xs" />
              <Input required type="datetime-local" value={nrTime} onChange={(e) => setNrTime(e.target.value)} className="h-9 text-xs" />
              <Input placeholder="Note (optional)" value={nrNote} onChange={(e) => setNrNote(e.target.value)} className="h-9 text-xs" />
              <Button type="submit" size="sm" className="sm:col-span-2">Submit Night Request</Button>
            </form>
          )}
          {nightReqs.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-xs">
              <div>
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={r.status} />
                  <span className="font-semibold">{r.type}</span>
                </div>
                <p className="text-muted-foreground">
                  {r.location} · {formatIstDateTime(r.requestedFor)} IST
                </p>
              </div>
              {(role === "SECURITY" || role === "ADMIN") && (
                <div className="flex gap-1.5">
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
                      onClick={async () => {
                        await fetch("/api/safety/night-requests", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: r.id, toStatus: "COMPLETED" }),
                        });
                        load();
                      }}
                    >
                      Complete
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Incident Reports */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Incident Reports</CardTitle>
          <CardDescription>Visible only to the reporter, wardens, security, and admin.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form onSubmit={addIncident} className="space-y-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input required placeholder="Incident title" value={iTitle} onChange={(e) => setITitle(e.target.value)} className="h-9 text-xs" />
              <Input required placeholder="Location" value={iLoc} onChange={(e) => setILoc(e.target.value)} className="h-9 text-xs" />
            </div>
            <Textarea required minLength={10} placeholder="Describe what happened..." value={iDesc} onChange={(e) => setIDesc(e.target.value)} className="min-h-[60px] text-xs" />
            <Button type="submit" size="sm">Report Incident</Button>
          </form>
          {incidents.map((inc) => (
            <div key={inc.id} className="rounded-lg border p-2.5 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <StatusBadge status={inc.status} />
                  <span className="font-semibold">{inc.title}</span>
                </div>
                <span className="text-muted-foreground">{formatIstDateTime(inc.createdAt)} IST</span>
              </div>
              <p className="text-muted-foreground">{inc.location} — {inc.description}</p>
              {isStaff && inc.status !== "RESOLVED" && (
                <div className="flex gap-1.5 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await fetch("/api/safety/incidents", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ id: inc.id, toStatus: "RESOLVED", note: "Resolved" }),
                      });
                      load();
                    }}
                  >
                    Mark Resolved
                  </Button>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
