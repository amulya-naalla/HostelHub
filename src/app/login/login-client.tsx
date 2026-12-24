"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldCheck, Smartphone, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBanner } from "@/components/ui/states";
import { ThemeToggle } from "@/components/theme-toggle";

const DEMO_ACCOUNTS = [
  { label: "Student (Kalam)", email: "student@iith.local", badge: "Student" },
  { label: "Warden (Kalam)", email: "warden@iith.local", badge: "Warden" },
  { label: "Security Gate", email: "security@iith.local", badge: "Security" },
  { label: "Mess Manager", email: "mess@iith.local", badge: "Mess" },
  { label: "Laundry Staff", email: "laundry@iith.local", badge: "Laundry" },
  { label: "Maintenance", email: "maintenance@iith.local", badge: "Maint." },
  { label: "Admin (HCU)", email: "admin@iith.local", badge: "Admin" },
];

export function LoginClient({ demoMode }: { demoMode: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitLogin = async (loginEmail: string, loginPassword: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign in failed");
        return;
      }
      router.push(data.user.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError("Could not reach server. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-8">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-xl font-bold text-primary-foreground shadow">
            H
          </div>
          <h1 className="text-2xl font-bold tracking-tight">HostelHub</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            One portal for hostel &amp; mess life at IIT Hyderabad
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>
              No open sign-up. Accounts are provisioned from the institute roster.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && <ErrorBanner message={error} />}
            <form
              className="space-y-3"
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
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@iith.local"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Sign in
              </Button>
            </form>
          </CardContent>
        </Card>

        {demoMode && (
          <Card className="border-primary/25 bg-primary/5">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  One-Click Demo Logins
                </CardTitle>
                <Link
                  href="/demo/sms"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Parent SMS
                </Link>
              </div>
              <CardDescription>
                Seeded fictional accounts (password: <code>Password@123</code>)
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2 pt-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => submitLogin(acc.email, "Password@123")}
                  className="flex flex-col items-start rounded-lg border bg-card px-3 py-2 text-left text-xs transition hover:border-primary/60 hover:bg-accent disabled:opacity-60"
                >
                  <span className="font-semibold">{acc.label}</span>
                  <span className="text-[10px] text-muted-foreground">{acc.email}</span>
                </button>
              ))}
            </CardContent>
          </Card>
        )}

        <p className="text-center text-[11px] text-muted-foreground">
          Demo data only · No payments or fees · Times shown in IST
        </p>
      </div>
    </div>
  );
}
