"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { LouvreProgress, type LouvreStage } from "@/components/ui/louvre-progress";
import { QrCodeDisplay } from "@/components/qr-code-display";
import { formatIstDateTime } from "@/lib/time";

const OUTPASS_STAGES: LouvreStage[] = [
  { key: "REQUEST", label: "Request" },
  { key: "AWAITING_PARENT", label: "Parent OTP" },
  { key: "PENDING_WARDEN", label: "Warden approval" },
  { key: "APPROVED", label: "Approved" },
];

function mapOutpassProgress(status: string, late: boolean, wardenNote: string | null) {
  switch (status.toUpperCase()) {
    case "AWAITING_PARENT":
      return { currentIndex: 1, allCompleted: false };
    case "PENDING_WARDEN":
      return { currentIndex: 2, allCompleted: false };
    case "APPROVED":
      return { currentIndex: 3, allCompleted: false };
    case "OUT":
      return {
        currentIndex: 3,
        allCompleted: true,
        note: late ? "Outside campus (marked late)." : "Outside campus — show QR on return.",
      };
    case "RETURNED":
      return {
        currentIndex: 3,
        allCompleted: true,
        note: late ? "Returned to campus (marked late)." : "Returned to campus.",
      };
    case "REJECTED":
      return {
        currentIndex: -1,
        allCompleted: false,
        note: wardenNote ? `Rejected: ${wardenNote}` : "Rejected.",
      };
    case "CANCELLED":
      return { currentIndex: -1, allCompleted: false, note: "Cancelled." };
    case "EXPIRED":
      return { currentIndex: -1, allCompleted: false, note: "Expired." };
    default:
      return { currentIndex: 0, allCompleted: false };
  }
}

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
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const digitRefs = useRef<(HTMLInputElement | null)[]>([]);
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
        setError(err.error || "Failed to load outpass.");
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
    setError(null);
    setSuccess(null);
    if (action === "verifyOtp" && String(extra?.otp ?? "").length !== 6) {
      setError("Enter all 6 digits of the parent OTP.");
      return;
    }
    if (action === "reject" && !String(extra?.note ?? "").trim()) {
      setError("Please enter a reason in the note box before rejecting.");
      return;
    }
    setActing(true);
    try {
      const res = await fetch(`/api/outpass/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Action failed.");
        return;
      }
      setSuccess(
        action === "verifyOtp"
          ? "Parent OTP verified. Sent to your warden for approval."
          : action === "resendOtp"
          ? "New OTP sent. Open Parent's phone in the header to read it in demo mode."
          : action === "pauseMeals"
          ? "Mess meals paused for your trip dates."
          : action === "arrived"
          ? "Safe arrival confirmed and warden notified."
          : "Outpass updated."
      );
      setOtpDigits(["", "", "", "", "", ""]);
      setNote("");
      await load();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setActing(false);
    }
  };

  const handleDigitChange = (idx: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, "");
    if (!cleaned) {
      setOtpDigits((prev) => prev.map((d, i) => (i === idx ? "" : d)));
      return;
    }
    // Support pasting full 6-digit code
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split("");
      setOtpDigits((prev) => prev.map((d, i) => chars[i] ?? d));
      digitRefs.current[Math.min(5, chars.length - 1)]?.focus();
      return;
    }
    setOtpDigits((prev) => prev.map((d, i) => (i === idx ? cleaned : d)));
    if (idx < 5) digitRefs.current[idx + 1]?.focus();
  };

  const handleDigitKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !otpDigits[idx] && idx > 0) {
      digitRefs.current[idx - 1]?.focus();
    }
  };

  if (loading) return <LoadingState label="Loading outpass…" />;
  if (!data) return <ErrorBanner message={error || "Outpass not found."} />;

  const o = data.outpass;
  const isOwner = o.studentId === userId;
  const isWardenOrAdmin = role === "WARDEN" || role === "ADMIN";
  const prog = mapOutpassProgress(o.status, o.late, o.wardenNote);
  const otpValue = otpDigits.join("");

  return (
    <div className="space-y-8">
      <div>
        <Button asChild variant="outline" size="sm">
          <Link href="/outpass">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All outpasses
          </Link>
        </Button>
      </div>

      {error && <ErrorBanner message={error} />}
      {success && (
        <p
          role="status"
          className="rounded-lg border border-rust/40 bg-rust/10 px-4 py-3 text-sm font-medium text-foreground"
        >
          {success}
        </p>
      )}

      {/* Main flow summary with LouvreProgress */}
      <section className="space-y-5 border-b border-border pb-8">
        <div>
          <h1 className="font-display text-3xl font-bold leading-[1.08] tracking-[-0.02em] text-foreground lg:text-4xl">
            {o.destination}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {o.studentName} {o.rollNo ? `(${o.rollNo})` : ""} · {o.hostelName}
            {o.roomNo ? `, Room ${o.roomNo}` : ""}
          </p>
        </div>

        <LouvreProgress
          stages={OUTPASS_STAGES}
          currentIndex={prog.currentIndex}
          allCompleted={prog.allCompleted}
          note={prog.note}
        />

        {o.arrivedAt && (
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-rust-text">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Safe arrival confirmed
          </p>
        )}

        <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Reason</dt>
            <dd className="font-medium text-foreground">{o.reason}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Scheduled out</dt>
            <dd className="font-medium text-foreground">{formatIstDateTime(o.outAt)} IST</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Expected return</dt>
            <dd className="font-medium text-foreground">{formatIstDateTime(o.expectedInAt)} IST</dd>
          </div>
          {o.actualOutAt && (
            <div>
              <dt className="text-muted-foreground">Actual exit</dt>
              <dd className="font-medium text-foreground">{formatIstDateTime(o.actualOutAt)} IST</dd>
            </div>
          )}
          {o.actualInAt && (
            <div>
              <dt className="text-muted-foreground">Actual return</dt>
              <dd className="font-medium text-foreground">{formatIstDateTime(o.actualInAt)} IST</dd>
            </div>
          )}
        </dl>
      </section>

      {/* Parent OTP step — 6 individual digit boxes */}
      {isOwner && o.status === "AWAITING_PARENT" && (
        <section className="space-y-4 rounded-xl border border-amber-text/70 bg-panel p-5 dark:border-amber">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold text-foreground">
              Enter parent OTP
            </h2>
            <p className="text-sm text-muted-foreground">
              Ask your parent for the 6-digit code sent to their mobile. In demo mode, click the{" "}
              <a
                href="/demo/sms"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-amber-text hover:underline"
              >
                Parent&apos;s phone
              </a>{" "}
              button in the header to read it.
            </p>
            <p className="text-xs text-muted-foreground">
              Attempts used: {o.otpAttempts}/5 · Resends: {o.otpResendCount}/3
            </p>
          </div>

          {o.otpLocked ? (
            <ErrorBanner message="OTP locked after 5 failed attempts. Cancel this outpass and create a new one." />
          ) : (
            <form
              noValidate
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                act("verifyOtp", { otp: otpValue });
              }}
            >
              {error && <ErrorBanner message={error} />}
              <div
                className="grid max-w-[336px] grid-cols-6 gap-1.5 sm:gap-2"
                role="group"
                aria-label="6-digit parent OTP"
              >
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    id={`otp-digit-${idx + 1}`}
                    name={`otp-digit-${idx + 1}`}
                    ref={(el) => {
                      digitRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? "one-time-code" : "off"}
                    maxLength={6}
                    aria-label={`OTP digit ${idx + 1}`}
                    value={digit}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                    className="h-14 w-full min-w-[44px] rounded-lg border border-border-strong bg-background text-center font-mono text-xl font-bold text-foreground focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
                  />
                ))}
              </div>
              <Button type="submit" disabled={acting}>
                {acting ? "Verifying…" : "Verify OTP"}
              </Button>
            </form>
          )}

          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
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
        </section>
      )}

      {/* Approved / Out — large QR on a white block in both themes */}
      {isOwner && o.qrToken && (o.status === "APPROVED" || o.status === "OUT") && (
        <section className="space-y-4 rounded-xl border border-border bg-panel p-5">
          <div>
            <h2 className="font-display text-2xl font-bold text-foreground">
              Gate pass QR code
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Show this at the security gate on exit and again on return. Contains a random token only.
            </p>
          </div>

          <div className="max-w-sm">
            <QrCodeDisplay
              value={o.qrToken}
              size={260}
              label={
                o.status === "APPROVED" ? "Ready for exit scan" : "Ready for return scan"
              }
            />
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {o.status === "OUT" && !o.arrivedAt && (
              <Button disabled={acting} onClick={() => act("arrived")}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                I have reached
              </Button>
            )}
            {!o.mealsPausedForTrip && (
              <Button
                variant="outline"
                disabled={acting}
                onClick={() => act("pauseMeals")}
              >
                <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                Pause mess meals for these dates
              </Button>
            )}
            {o.status === "APPROVED" && (
              <Button
                variant="destructive"
                disabled={acting}
                onClick={() => act("cancel")}
              >
                Cancel outpass
              </Button>
            )}
          </div>
        </section>
      )}

      {/* Warden review */}
      {isWardenOrAdmin && !isOwner && o.status === "PENDING_WARDEN" && (
        <section className="space-y-3 rounded-xl border border-amber-text/60 bg-panel p-5 dark:border-amber/60">
          <h2 className="font-display text-xl font-bold text-foreground">Warden approval</h2>
          {error && <ErrorBanner message={error} />}
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional approval note (required for rejection)"
          />
          <div className="flex flex-wrap gap-2">
            <Button disabled={acting} onClick={() => act("approve", { note })}>
              Approve and issue QR
            </Button>
            <Button
              variant="destructive"
              disabled={acting}
              onClick={() => act("reject", { note })}
            >
              Reject
            </Button>
          </div>
        </section>
      )}

      {isOwner && o.status === "PENDING_WARDEN" && (
        <div>
          <Button variant="destructive" disabled={acting} onClick={() => act("cancel")}>
            Cancel outpass
          </Button>
        </div>
      )}

      {/* History */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-foreground">History</h2>
        <div className="divide-y divide-border border-y border-border">
          {data.events.map((ev) => (
            <div key={ev.id} className="space-y-1 py-4">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <StatusBadge status={ev.toStatus} />
                <span className="text-muted-foreground">
                  {ev.actor ? `${ev.actor.name} (${ev.actor.role})` : "System"} ·{" "}
                  {formatIstDateTime(ev.at)} IST
                </span>
              </div>
              {ev.note && <p className="text-sm text-foreground">{ev.note}</p>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
