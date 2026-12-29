"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBanner } from "@/components/ui/states";
import { ThemeToggle } from "@/components/theme-toggle";

const PRIMARY_DEMO_ACCOUNTS = [
  { label: "Student, Kalam hostel", email: "student@iith.local" },
  { label: "Warden, Kalam hostel", email: "warden@iith.local" },
  { label: "Security gate", email: "security@iith.local" },
  { label: "Mess manager", email: "mess@iith.local" },
];

const SECONDARY_DEMO_ACCOUNTS = [
  { label: "Laundry", email: "laundry@iith.local" },
  { label: "Maintenance", email: "maintenance@iith.local" },
  { label: "Admin", email: "admin@iith.local" },
];

export function LoginClient({ demoMode }: { demoMode: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitLogin = async (loginEmail: string, loginPassword: string) => {
    setError(null);
    const trimmedEmail = loginEmail.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!loginPassword) {
      setError("Please enter your password.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, password: loginPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Sign in failed. Check your email and password.");
        return;
      }
      router.push(data.user.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground lg:flex-row">
      {/* Left: Dusk hostel image (~57% on desktop, short banner on phone) */}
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
            Your room&apos;s up there somewhere.
          </p>
        </div>
      </div>

      {/* Right: Sign-in form column (~43% on desktop) */}
      <main className="flex flex-1 flex-col justify-center px-4 py-8 sm:px-8 lg:w-[43%] lg:px-12 lg:py-12">
        <div className="mx-auto w-full max-w-md space-y-6">
          {/* Top wordmark + theme toggle */}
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
            <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground">
              Sign in
            </h1>
            <p className="text-sm text-muted-foreground">
              Accounts come from the hostel roster. There&apos;s no sign-up.
            </p>
          </div>

          {error && <ErrorBanner message={error} />}

          <form
            noValidate
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submitLogin(email, password);
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@iith.local"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="password">Password</Label>
                <Link
                  href="/forgot-password"
                  className="text-sm font-medium text-amber-text hover:underline focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Your password"
              />
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          {demoMode && (
            <section className="space-y-3 border-t border-border pt-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-sans text-sm font-semibold text-foreground">
                  Try a demo account
                </h2>
                <a
                  href="/demo/sms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium text-amber-text hover:underline focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
                >
                  Parent&apos;s phone simulator
                </a>
              </div>

              <div className="divide-y divide-border border-y border-border">
                {PRIMARY_DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => submitLogin(acc.email, "Password@123")}
                    className="flex min-h-[48px] w-full items-center justify-between gap-3 px-1 py-2.5 text-left text-sm transition-colors hover:bg-panel focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-3px] focus-visible:outline-amber disabled:opacity-50"
                  >
                    <span className="font-medium text-foreground">{acc.label}</span>
                    <span className="shrink-0 font-semibold text-amber-text">Enter</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {SECONDARY_DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => submitLogin(acc.email, "Password@123")}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-border-strong bg-transparent px-4 text-sm font-semibold text-foreground transition-colors hover:bg-raised focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber disabled:opacity-50"
                  >
                    {acc.label}
                  </button>
                ))}
              </div>

              <p className="text-xs text-muted-foreground">
                Demo data only. Password for seeded accounts: <code className="font-mono text-foreground">Password@123</code>. Times shown in IST.
              </p>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
