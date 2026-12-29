"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, StatusBadge } from "@/components/ui/states";
import { QrScanner } from "@/components/qr-scanner";
import { formatIstDateTime } from "@/lib/time";

interface ScanResult {
  outpass: {
    id: string;
    studentName: string;
    rollNo: string | null;
    roomNo: string | null;
    photoUrl: string | null;
    hostelName: string;
    destination: string;
    reason: string;
    outAt: string;
    expectedInAt: string;
    status: string;
  };
  suggestedDirection: "EXIT" | "RETURN" | null;
  warning: string | null;
}

export default function SecurityScanPage() {
  const [token, setToken] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const lookup = async (scannedToken: string) => {
    setError(null);
    setSuccess(null);
    setResult(null);
    setToken(scannedToken);
    setBusy(true);
    try {
      const res = await fetch("/api/outpass/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: scannedToken, confirm: false }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Invalid QR code");
        return;
      }
      setResult(json);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!result?.suggestedDirection) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/outpass/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          confirm: true,
          direction: result.suggestedDirection,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not confirm scan");
        return;
      }
      setSuccess(
        `Confirmed ${json.direction}${json.late ? " (marked LATE)" : ""}. New status: ${json.status}.`
      );
      setResult(null);
      setToken("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Button asChild variant="outline" size="sm">
        <Link href="/staff/security">
          <ArrowLeft className="h-4 w-4" /> Security Desk
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>Gate QR Scanner</CardTitle>
          <CardDescription>
            Scan a student&apos;s outpass QR code with your camera, or paste the pass token manually.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <QrScanner onScan={lookup} placeholder="Enter HH-OP-... token" />
          {error && <ErrorBanner message={error} />}
          {success && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              {success}
            </div>
          )}

          {result && (
            <div className="rounded-xl border bg-muted/40 p-4 space-y-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  {result.outpass.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={result.outpass.photoUrl}
                      alt={`${result.outpass.studentName} photo`}
                      className="h-14 w-14 rounded-full border border-border object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-full border border-border bg-muted text-lg font-bold text-muted-foreground">
                      {result.outpass.studentName.charAt(0)}
                    </div>
                  )}
                  <div>
                    <p className="text-base font-bold">{result.outpass.studentName}</p>
                    <p className="text-xs text-muted-foreground">
                      {result.outpass.rollNo} · {result.outpass.hostelName}{" "}
                      {result.outpass.roomNo ? `Room ${result.outpass.roomNo}` : ""}
                    </p>
                  </div>
                </div>
                <StatusBadge status={result.outpass.status} />
              </div>
              <div className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
                <p><strong>Destination:</strong> {result.outpass.destination}</p>
                <p><strong>Reason:</strong> {result.outpass.reason}</p>
                <p><strong>Out:</strong> {formatIstDateTime(result.outpass.outAt)} IST</p>
                <p><strong>Expected Back:</strong> {formatIstDateTime(result.outpass.expectedInAt)} IST</p>
              </div>
              {result.warning && <Badge variant="warning">{result.warning}</Badge>}
              {result.suggestedDirection && (
                <Button disabled={busy} onClick={confirm} className="w-full">
                  Confirm {result.suggestedDirection}
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
