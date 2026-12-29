"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState, ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { SosHoldButton } from "@/components/sos-button";
import { QrCodeDisplay } from "@/components/qr-code-display";
import { formatIstDateTime } from "@/lib/time";

export default function SafetyPage() {
  const [role, setRole] = useState("STUDENT");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<
    { id: string; name: string; phone: string; relation: string }[]
  >([]);
  const [nightReqs, setNightReqs] = useState<
    {
      id: string;
      type: string;
      location: string;
      requestedFor: string;
      note: string | null;
      status: string;
      student?: { name: string };
    }[]
  >([]);
  const [visitors, setVisitors] = useState<
    {
      id: string;
      visitorName: string;
      visitorPhone: string;
      relation: string;
      purpose: string;
      expectedAt: string;
      status: string;
      initiatedBy: string;
      qrToken: string | null;
      studentName: string;
    }[]
  >([]);
  const [incidents, setIncidents] = useState<
    {
      id: string;
      title: string;
      description: string;
      location: string;
      status: string;
      createdAt: string;
      reporter?: { name: string };
    }[]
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

  const didInitialLoad = useRef(false);

  const load = async () => {
    if (!didInitialLoad.current) setLoading(true);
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
      didInitialLoad.current = true;
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [formErrors, setFormErrors] = useState<Record<string, string | null>>({});

  const setFormErr = (key: string, msg: string | null) => {
    setFormErrors((prev) => ({ ...prev, [key]: msg }));
    if (msg) setError(msg);
  };

  const addContact = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFormErr("contact", null);
    if (!tcName.trim() || !tcPhone.trim() || !tcRel.trim()) {
      setFormErr("contact", "Name, phone number, and relation are all required.");
      return;
    }
    try {
      const res = await fetch("/api/safety/trusted-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: tcName, phone: tcPhone, relation: tcRel }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setFormErr("contact", d.error || "Could not add contact.");
      setTcName("");
      setTcPhone("");
      setTcRel("");
      load();
    } catch {
      setFormErr("contact", "Could not reach the server. Please try again.");
    }
  };

  const addNightReq = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFormErr("night", null);
    if (!nrType.trim() || !nrLoc.trim() || !nrTime) {
      setFormErr("night", "Request type, location, and time are all required.");
      return;
    }
    try {
      const res = await fetch("/api/safety/night-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: nrType,
          location: nrLoc,
          requestedFor: nrTime,
          note: nrNote,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setFormErr("night", d.error || "Could not submit night request.");
      setNrLoc("");
      setNrNote("");
      load();
    } catch {
      setFormErr("night", "Could not reach the server. Please try again.");
    }
  };

  const addVisitor = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFormErr("visitor", null);
    if (!vName.trim() || !vPhone.trim() || !vRel.trim() || !vPurpose.trim() || !vTime) {
      setFormErr("visitor", "Visitor name, phone, relation, purpose, and arrival time are all required.");
      return;
    }
    try {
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
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setFormErr("visitor", d.error || "Could not request visitor pass.");
      setVName("");
      setVPhone("");
      setVRel("");
      setVPurpose("");
      setVStudent("");
      load();
    } catch {
      setFormErr("visitor", "Could not reach the server. Please try again.");
    }
  };

  const addIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFormErr("incident", null);
    if (!iTitle.trim() || !iLoc.trim()) {
      setFormErr("incident", "Incident title and location are required.");
      return;
    }
    if (iDesc.trim().length < 10) {
      setFormErr("incident", "Description must be at least 10 characters.");
      return;
    }
    try {
      const res = await fetch("/api/safety/incidents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: iTitle, location: iLoc, description: iDesc }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setFormErr("incident", d.error || "Could not report incident.");
      setITitle("");
      setILoc("");
      setIDesc("");
      load();
    } catch {
      setFormErr("incident", "Could not reach the server. Please try again.");
    }
  };

  const visitorAction = async (id: string, action: string) => {
    setError(null);
    const res = await fetch(`/api/safety/visitors/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        note: action === "reject" ? "Declined" : undefined,
      }),
    });
    const d = await res.json();
    if (!res.ok) return setError(d.error || "Action failed.");
    load();
  };

  if (loading) return <LoadingState label="Loading safety center…" />;

  const isStaff = ["WARDEN", "SECURITY", "ADMIN"].includes(role);

  return (
    <div className="space-y-10">
      <div className="space-y-1">
        <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground lg:text-[48px]">
          Safety center
        </h1>
        <p className="text-sm text-muted-foreground">
          Emergency SOS, trusted contacts, night security, visitors and incident reports.
        </p>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* SOS block on top */}
      <section className="max-w-2xl">
        <SosHoldButton emergencyPhone="112" />
      </section>

      {/* Trusted Contacts */}
      <section className="space-y-4 border-t border-border pt-8">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">
            Trusted contacts ({contacts.length}/3)
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Shown to your warden and security only while you have an active SOS alert.
          </p>
        </div>

        {contacts.length === 0 ? (
          <EmptyState
            title="No trusted contacts added"
            description="Add up to 3 family or friend contacts below for emergencies."
          />
        ) : (
          <div className="divide-y divide-border border-y border-border">
            {contacts.map((c) => (
              <div
                key={c.id}
                className="flex min-h-[60px] items-center justify-between gap-3 py-3"
              >
                <div>
                  <p className="text-base font-semibold text-foreground">
                    {c.name}{" "}
                    <span className="font-normal text-muted-foreground">
                      ({c.relation})
                    </span>
                  </p>
                  <p className="font-mono text-sm text-muted-foreground">{c.phone}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Remove ${c.name}`}
                  onClick={async () => {
                    await fetch(`/api/safety/trusted-contacts?id=${c.id}`, {
                      method: "DELETE",
                    });
                    load();
                  }}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong text-sos hover:bg-raised"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}

        {contacts.length < 3 && (
          <form
            noValidate
            onSubmit={addContact}
            className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-panel p-5 sm:grid-cols-4"
          >
            {formErrors.contact && (
              <div className="sm:col-span-4">
                <ErrorBanner message={formErrors.contact} />
              </div>
            )}
            <Input
              id="tc-name"
              required
              placeholder="Name"
              value={tcName}
              onChange={(e) => setTcName(e.target.value)}
            />
            <Input
              id="tc-phone"
              required
              placeholder="Phone"
              value={tcPhone}
              onChange={(e) => setTcPhone(e.target.value)}
            />
            <Input
              id="tc-rel"
              required
              placeholder="Relation"
              value={tcRel}
              onChange={(e) => setTcRel(e.target.value)}
            />
            <Button type="submit" variant="outline">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Add contact
            </Button>
          </form>
        )}
      </section>

      {/* Night Security Requests */}
      <section className="space-y-4 border-t border-border pt-8">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">
            Night request
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Request an escort walk or night-time security assistance.
          </p>
        </div>

        {role === "STUDENT" && (
          <form
            noValidate
            onSubmit={addNightReq}
            className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-panel p-5 sm:grid-cols-2"
          >
            {formErrors.night && (
              <div className="sm:col-span-2">
                <ErrorBanner message={formErrors.night} />
              </div>
            )}
            <Input
              id="nr-type"
              required
              placeholder="Type (e.g., Escort walk)"
              value={nrType}
              onChange={(e) => setNrType(e.target.value)}
            />
            <Input
              id="nr-loc"
              required
              placeholder="Location"
              value={nrLoc}
              onChange={(e) => setNrLoc(e.target.value)}
            />
            <Input
              id="nr-time"
              required
              type="datetime-local"
              aria-label="Requested date and time"
              value={nrTime}
              onChange={(e) => setNrTime(e.target.value)}
            />
            <Input
              id="nr-note"
              placeholder="Note (optional)"
              value={nrNote}
              onChange={(e) => setNrNote(e.target.value)}
            />
            <Button type="submit" variant="outline" className="sm:col-span-2 sm:w-fit">
              Submit night request
            </Button>
          </form>
        )}

        {nightReqs.length > 0 && (
          <div className="divide-y divide-border border-y border-border">
            {nightReqs.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={r.status} />
                    <span className="text-base font-semibold text-foreground">
                      {r.type}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {r.location} · {formatIstDateTime(r.requestedFor)} IST
                  </p>
                </div>
                {(role === "SECURITY" || role === "ADMIN") && (
                  <div className="flex gap-2">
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
                {role === "STUDENT" &&
                  ["REQUESTED", "ACCEPTED"].includes(r.status) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await fetch("/api/safety/night-requests", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ id: r.id, toStatus: "CANCELLED" }),
                        });
                        load();
                      }}
                    >
                      Cancel request
                    </Button>
                  )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Visitors */}
      <section className="space-y-4 border-t border-border pt-8">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">Visitor</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Pre-request a visitor pass or confirm an unannounced visitor logged by security.
          </p>
        </div>

        <form
          noValidate
          onSubmit={addVisitor}
          className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-panel p-5 sm:grid-cols-2"
        >
          {formErrors.visitor && (
            <div className="sm:col-span-2">
              <ErrorBanner message={formErrors.visitor} />
            </div>
          )}
          {(role === "SECURITY" || role === "ADMIN") && (
            <Input
              id="v-student"
              placeholder="Student email or roll number (for unannounced)"
              value={vStudent}
              onChange={(e) => setVStudent(e.target.value)}
              className="sm:col-span-2"
            />
          )}
          <Input
            id="v-name"
            required
            placeholder="Visitor name"
            value={vName}
            onChange={(e) => setVName(e.target.value)}
          />
          <Input
            id="v-phone"
            required
            placeholder="Visitor phone"
            value={vPhone}
            onChange={(e) => setVPhone(e.target.value)}
          />
          <Input
            id="v-rel"
            required
            placeholder="Relation"
            value={vRel}
            onChange={(e) => setVRel(e.target.value)}
          />
          <Input
            id="v-purpose"
            required
            placeholder="Purpose"
            value={vPurpose}
            onChange={(e) => setVPurpose(e.target.value)}
          />
          <Input
            id="v-time"
            required
            type="datetime-local"
            aria-label="Expected arrival date and time"
            value={vTime}
            onChange={(e) => setVTime(e.target.value)}
          />
          <Button type="submit" variant="outline">
            Request visitor pass
          </Button>
        </form>

        {visitors.length > 0 && (
          <div className="divide-y divide-border border-y border-border">
            {visitors.map((v) => (
              <div key={v.id} className="space-y-3 py-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={v.status} />
                    <span className="text-base font-semibold text-foreground">
                      {v.visitorName}
                    </span>
                    {v.initiatedBy === "SECURITY" && (
                      <span className="text-xs font-semibold text-amber-text">
                        Unannounced
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatIstDateTime(v.expectedAt)} IST
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  For {v.studentName} · {v.relation} · {v.purpose} · {v.visitorPhone}
                </p>
                <div className="flex flex-wrap gap-2">
                  {role === "STUDENT" && v.status === "AWAITING_STUDENT" && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => visitorAction(v.id, "studentConfirm")}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Confirm visitor
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => visitorAction(v.id, "reject")}
                      >
                        Decline
                      </Button>
                    </>
                  )}
                  {(role === "WARDEN" || role === "ADMIN") &&
                    v.status === "PENDING_WARDEN" && (
                      <>
                        <Button size="sm" onClick={() => visitorAction(v.id, "approve")}>
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => visitorAction(v.id, "reject")}
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  {(role === "SECURITY" || role === "ADMIN") &&
                    v.status === "APPROVED" && (
                      <Button size="sm" onClick={() => visitorAction(v.id, "scanIn")}>
                        Check in
                      </Button>
                    )}
                  {(role === "SECURITY" || role === "ADMIN") && v.status === "IN" && (
                    <Button size="sm" onClick={() => visitorAction(v.id, "scanOut")}>
                      Check out
                    </Button>
                  )}
                </div>
                {v.qrToken && ["APPROVED", "IN"].includes(v.status) && (
                  <div className="max-w-xs pt-2">
                    <QrCodeDisplay value={v.qrToken} size={180} label="Visitor pass QR" />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Incident Reports */}
      <section className="space-y-4 border-t border-border pt-8">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">Incident</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Visible only to the reporter, wardens, security and admin.
          </p>
        </div>

        <form
          noValidate
          onSubmit={addIncident}
          className="space-y-3 rounded-xl border border-border bg-panel p-5"
        >
          {formErrors.incident && <ErrorBanner message={formErrors.incident} />}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              id="inc-title"
              required
              placeholder="Incident title"
              value={iTitle}
              onChange={(e) => setITitle(e.target.value)}
            />
            <Input
              id="inc-loc"
              required
              placeholder="Location"
              value={iLoc}
              onChange={(e) => setILoc(e.target.value)}
            />
          </div>
          <Textarea
            id="inc-desc"
            required
            minLength={10}
            placeholder="Describe what happened…"
            value={iDesc}
            onChange={(e) => setIDesc(e.target.value)}
          />
          <Button type="submit" variant="outline">
            Report incident
          </Button>
        </form>

        {incidents.length > 0 && (
          <div className="divide-y divide-border border-y border-border">
            {incidents.map((inc) => (
              <div key={inc.id} className="space-y-2 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={inc.status} />
                    <span className="text-base font-semibold text-foreground">
                      {inc.title}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatIstDateTime(inc.createdAt)} IST
                  </span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {inc.location} — {inc.description}
                </p>
                {isStaff && inc.status !== "RESOLVED" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await fetch("/api/safety/incidents", {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          id: inc.id,
                          toStatus: "RESOLVED",
                          note: "Resolved",
                        }),
                      });
                      load();
                    }}
                  >
                    Mark resolved
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
