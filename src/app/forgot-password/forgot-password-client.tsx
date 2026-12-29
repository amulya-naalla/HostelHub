"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBanner } from "@/components/ui/states";
import { ThemeToggle } from "@/components/theme-toggle";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ForgotPasswordClient({ demoMode }: { demoMode: boolean }) {
  const [step, setStep] = useState<"request" | "reset" | "done">("request");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const requestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not request a reset code. Please try again.");
        return;
      }
      setNotice(
        data.message ||
          "If an active account exists for that email, a 6-digit reset code has been sent."
      );
      setStep("reset");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    const cleanedCode = code.trim();
    if (!EMAIL_RE.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!/^\d{6}$/.test(cleanedCode)) {
      setError("Reset code must be exactly 6 digits.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword.length > 100) {
      setError("New password must be at most 100 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmedEmail,
          code: cleanedCode,
          newPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not reset password. Please check the code and try again.");
        return;
      }
      setNotice(data.message || "Password updated. You can now sign in.");
      setCode("");
      setNewPassword("");
      setConfirmPassword("");
      setStep("done");
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground lg:flex-row">
      {/* Left: Dusk hostel image (~57% on desktop, matching /login) */}
      <div className="relative h-56 w-full shrink-0 overflow-hidden sm:h-64 lg:h-auto lg:min-h-screen lg:w-[57%]">
        <img
          src="/landing/hero.webp"
          alt="IIT Hyderabad hostel block at dusk with lit windows"
          className="h-full w-full origin-[54%_47%] scale-[1.65] object-cover object-center lg:scale-[2.1]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-transparent"
        />
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8 lg:p-12">
          <p className="max-w-xl font-display text-3xl font-bold leading-[1.12] tracking-[-0.02em] text-foreground sm:text-4xl sm:leading-[1.1] lg:text-[56px] lg:leading-[1.06]">
            Reset your password.
          </p>
        </div>
      </div>

      {/* Right: Reset form column */}
      <main className="flex flex-1 flex-col justify-center px-4 py-8 sm:px-8 lg:w-[43%] lg:px-12 lg:py-12">
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="flex items-center justify-between gap-4">
            <Link
              href="/"
              className="font-display text-[22px] font-bold leading-none tracking-[-0.02em] text-foreground focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              HostelHub
            </Link>
            <ThemeToggle />
          </div>

          <div className="space-y-1.5">
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-amber-text hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to sign in
            </Link>
            <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground">
              Forgot password
            </h1>
            <p className="text-sm text-muted-foreground">
              {step === "request"
                ? "Enter your hostel account email to receive a 6-digit reset code."
                : step === "reset"
                ? "Enter the 6-digit reset code and choose a new password (min 8 characters)."
                : "Your password has been updated and older sessions have been signed out."}
            </p>
          </div>

          {error && <ErrorBanner message={error} />}

          {notice && step !== "done" && (
            <div
              role="status"
              className="rounded-lg border border-amber-text/50 bg-panel px-4 py-3 text-sm text-foreground dark:border-amber/60"
            >
              {notice}
              {demoMode && step === "reset" && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Demo mode:{" "}
                  <a
                    href="/demo/sms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-amber-text hover:underline"
                  >
                    Open Parent&apos;s phone simulator
                  </a>{" "}
                  to read the reset code.
                </p>
              )}
            </div>
          )}

          {step === "request" && (
            <form noValidate className="space-y-4" onSubmit={requestCode}>
              <div className="space-y-1.5">
                <Label htmlFor="reset-email">Email</Label>
                <Input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@iith.local"
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Sending code…" : "Send reset code"}
              </Button>
              <p className="text-xs text-muted-foreground">
                No access to your registered phone? Ask Admin (HCU) to reset your account password.
              </p>
            </form>
          )}

          {step === "reset" && (
            <form noValidate className="space-y-4" onSubmit={submitReset}>
              <div className="space-y-1.5">
                <Label htmlFor="reset-email-confirm">Email</Label>
                <Input
                  id="reset-email-confirm"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@iith.local"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reset-code">6-digit reset code</Label>
                <Input
                  id="reset-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="font-mono tracking-widest"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reset-new-password">New password (min 8 characters)</Label>
                <Input
                  id="reset-new-password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
                {newPassword.length > 0 && newPassword.length < 8 && (
                  <p className="text-xs text-sos">
                    Password must be at least 8 characters ({newPassword.length}/8).
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reset-confirm-password">Confirm new password</Label>
                <Input
                  id="reset-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Updating password…" : "Reset password"}
              </Button>
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setError(null);
                  setNotice(null);
                  setStep("request");
                }}
                className="w-full text-center text-sm font-medium text-amber-text hover:underline"
              >
                Need a new code? Send again
              </button>
            </form>
          )}

          {step === "done" && (
            <div className="space-y-4">
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-rust/40 bg-rust/10 px-4 py-3 text-sm text-foreground"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-rust-text" aria-hidden="true" />
                <span>{notice}</span>
              </div>
              <Button asChild className="w-full">
                <Link href="/login">Go to sign in</Link>
              </Button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
