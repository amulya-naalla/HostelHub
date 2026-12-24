"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Smartphone, CheckCircle2, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { QrCodeDisplay } from "@/components/qr-code-display";
import { formatIstDateTime } from "@/lib/time";

interface OutpassDetail {
  outpass: {
    id: string;
    studentId: string;
    studentName: string;
    rollNo: string | null;
    roomNo: string | null;
    hostelName: string;
    outAt: string;
    expectedInAt: string;
    actualOutAt: string | null;
    actualInAt: string | null;
    destination: string;
    reason: string;
    status: string;
    late: boolean;
    arrivedAt: string | null;
    wardenNote: string | null;
    otpAttempts: number;
    otpLocked: boolean;
    otpResendCount: number;
    mealsPausedForTrip: boolean;
    qrToken: string | null;
  };
  events: {
    id: string;
    toStatus: string;
    note: string | null;
    at: string;
    actor: { name: string; role: string } | null;
  }[];
}

export default function OutpassDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<OutpassDetail | null>(null);
  const [role, setRole] = useState("STUDENT");
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [note, setNote] = useState("");
  const [acting, setActing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [meRes, oRes] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch(`/api/outpass/${id}`, { cache: "no-store" }),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setRole(me.user?.role ?? "STUDENT");
        setUserId(me.user?.id ?? "");
      }
      if (!oRes.ok) {
        const err = await oRes.json();
        setError(err.error || "Failed to load outpass");
        return;
      }
      setData(await oRes.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const act = async (action: string, extra?: Record<string, unknown>) => {
    setActing(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch(`/api/outpass/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Action failed");
        return;
      }
      setSuccess(
        action === "verifyOtp"
          ? "Parent OTP verified! Sent to warden for approval."
          : action === "resendOtp"
          ? "New OTP sent to parent's phone simulator."
          : action === "pauseMeals"
          ? "Mess meals paused for your trip dates!"
          : action === "arrived"
          ? "Safe arrival confirmed and warden notified."
          : "Outpass updated."
      );
      setOtp("");
      setNote("");
      await load();
    } finally {
      setActing(false);
    }
  };

  if (loading) return <LoadingState />;
  if (!data) return <ErrorBanner message={error || "Not found"} />;

  const o = data.outpass;
  const isOwner = o.studentId === userId;
  const isWardenOrAdmin = role === "WARDEN" || role === "ADMIN";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button asChild variant="outline" size="sm">
          <Link href="/outpass">
            <ArrowLeft className="h-4 w-4" /> All outpasses
          </Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link href="/demo/sms">
            <Smartphone className="h-4 w-4" /> Parent SMS Simulator
          </Link>
        </Button>
      </div>

      {error && <ErrorBanner message={error} />}
      {success && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
          {success}
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={o.status} />
            {o.late && <Badge variant="danger">Late Entry</Badge>}
            {o.arrivedAt && (
              <Badge variant="success">
                <CheckCircle2 className="mr-1 h-3 w-3" /> Safe arrival confirmed
              </Badge>
            )}
          </div>
          <CardTitle className="mt-1 text-lg">{o.destination}</CardTitle>
          <CardDescription>
            {o.studentName} {o.rollNo ? `(${o.rollNo})` : ""} · {o.hostelName}
            {o.roomNo ? ` Room ${o.roomNo}` : ""}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <span className="text-muted-foreground">Reason:</span> {o.reason}
          </p>
          <p>
            <span className="text-muted-foreground">Scheduled Out:</span>{" "}
            {formatIstDateTime(o.outAt)} IST
          </p>
          <p>
            <span className="text-muted-foreground">Expected Return:</span>{" "}
            {formatIstDateTime(o.expectedInAt)} IST
          </p>
          {o.actualOutAt && (
            <p>
              <span className="text-muted-foreground">Actual Exit:</span>{" "}
              {formatIstDateTime(o.actualOutAt)} IST
            </p>
          )}
          {o.actualInAt && (
            <p>
              <span className="text-muted-foreground">Actual Return:</span>{" "}
              {formatIstDateTime(o.actualInAt)} IST
            </p>
          )}
          {o.wardenNote && (
            <p className="rounded-lg bg-muted p-2 text-xs">
              <strong>Warden note:</strong> {o.wardenNote}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Parent OTP Entry */}
      {isOwner && o.status === "AWAITING_PARENT" && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader>
            <CardTitle className="text-base">Enter Parent OTP</CardTitle>
            <CardDescription>
              Ask your parent for the 6-digit OTP sent to their registered mobile (open{" "}
              <Link href="/demo/sms" className="font-semibold text-primary underline">
                /demo/sms
              </Link>{" "}
              in demo mode). Attempts used: {o.otpAttempts}/5 · Resends: {o.otpResendCount}/3.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {o.otpLocked ? (
              <ErrorBanner message="OTP locked after 5 failed attempts. Please cancel this outpass and create a new one." />
            ) : (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  act("verifyOtp", { otp });
                }}
              >
                <Input
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="6-digit OTP"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                />
                <Button type="submit" disabled={acting}>
                  Verify
                </Button>
              </form>
            )}
            <div className="flex flex-wrap gap-2">
              {!o.otpLocked && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={acting || o.otpResendCount >= 3}
                  onClick={() => act("resendOtp")}
                >
                  Resend OTP
                </Button>
              )}
              <Button
                size="sm"
                variant="destructive"
                disabled={acting}
                onClick={() => act("cancel")}
              >
                Cancel outpass
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* QR Code Display for Approved / Out */}
      {isOwner && o.qrToken && (o.status === "APPROVED" || o.status === "OUT") && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Gate Pass QR Code</CardTitle>
            <CardDescription>
              Show this at the security gate on exit and again on return. Contains a random token only (no personal data).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <QrCodeDisplay
              value={o.qrToken}
              label={o.status === "APPROVED" ? "Ready for EXIT scan" : "Ready for RETURN scan"}
            />
            <div className="flex flex-wrap gap-2">
              {!o.mealsPausedForTrip && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={acting}
                  onClick={() => act("pauseMeals")}
                >
                  <UtensilsCrossed className="h-4 w-4" /> Pause mess meals for these dates
                </Button>
              )}
              {o.status === "OUT" && !o.arrivedAt && (
                <Button size="sm" disabled={acting} onClick={() => act("arrived")}>
                  <CheckCircle2 className="h-4 w-4" /> I have reached
                </Button>
              )}
              {o.status === "APPROVED" && (
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={acting}
                  onClick={() => act("cancel")}
                >
                  Cancel outpass
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Warden Review */}
      {isWardenOrAdmin && !isOwner && o.status === "PENDING_WARDEN" && (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="text-base">Warden Approval</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional approval note (required for rejection)"
            />
            <div className="flex gap-2">
              <Button disabled={acting} onClick={() => act("approve", { note })}>
                Approve &amp; Issue QR
              </Button>
              <Button
                variant="destructive"
                disabled={acting}
                onClick={() => act("reject", { note })}
              >
                Reject
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Cancel button for pending student outpass */}
      {isOwner && o.status === "PENDING_WARDEN" && (
        <Button size="sm" variant="destructive" disabled={acting} onClick={() => act("cancel")}>
          Cancel outpass
        </Button>
      )}

      {/* Timeline */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.events.map((ev) => (
            <div key={ev.id} className="border-l-2 border-primary/40 pl-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={ev.toStatus} />
                <span className="text-muted-foreground">
                  {ev.actor ? `${ev.actor.name} (${ev.actor.role})` : "System"} ·{" "}
                  {formatIstDateTime(ev.at)} IST
                </span>
              </div>
              {ev.note && <p className="mt-1">{ev.note}</p>}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
