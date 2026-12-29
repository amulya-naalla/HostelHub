"use client";

import { useEffect, useState } from "react";
import { RotateCcw, Save, Upload, Ban, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, LoadingState } from "@/components/ui/states";
import { formatIstDateTime } from "@/lib/time";

interface AdminData {
  demoMode: boolean;
  hostels: { id: string; name: string }[];
  messes: { id: string; name: string; monthlyCapacity: number }[];
  facilities: { id: string; name: string; sport: string; capacityPerUnit: number }[];
  settings: { key: string; value: string; description: string | null }[];
  users: {
    id: string;
    name: string;
    email: string;
    role: string;
    rollNo: string | null;
    roomNo: string | null;
    parentMobile: string | null;
    phone: string | null;
    photoUrl: string | null;
    isActive: boolean;
    hostelId: string | null;
    messId: string | null;
    hostel: { name: string } | null;
    mess: { name: string } | null;
  }[];
  sportsSlots: { id: string; label: string | null; date: string | null; startsAt: string; blocked: boolean; blockReason: string | null }[];
  mealSlots: { id: string; resourceId: string; label: string | null; date: string | null; capacity: number; bookedCount: number; blocked: boolean }[];
  venueCodes: { id: string; venue: string; sport: string; checkInCode: string | null }[];
  blockedStudents: { id: string; name: string; email: string; sportsBlockedUntil: string }[];
  auditLogs: { id: string; action: string; entityType: string; reason: string | null; at: string; actor: { name: string; role: string } }[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROOM_NO_RE = /^\d{1,10}$/;
const PHONE_10_RE = /^\d{10}$/;

function isValidPhone(val: string): boolean {
  return PHONE_10_RE.test(val);
}

function parseIntInRange(raw: string, min: number, max: number): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

export default function AdminPage() {
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sectionErrors, setSectionErrors] = useState<Record<string, string | null>>({});
  const [csv, setCsv] = useState("name,email,role,hostel,roomNo,rollNo,parentMobile\n");
  const [settingVals, setSettingVals] = useState<Record<string, string>>({});
  const [messCaps, setMessCaps] = useState<Record<string, string>>({});
  const [facCaps, setFacCaps] = useState<Record<string, string>>({});
  const [blockReason, setBlockReason] = useState("Maintenance");

  // User management
  const [nu, setNu] = useState({ name: "", email: "", role: "STUDENT", password: "", hostelId: "", messId: "", roomNo: "", rollNo: "", parentMobile: "", phone: "" });
  const [nuErrors, setNuErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    roomNo?: string;
    parentMobile?: string;
    phone?: string;
  }>({});
  const [editUserId, setEditUserId] = useState<string | null>(null);
  const [eu, setEu] = useState({ hostelId: "", messId: "", roomNo: "", rollNo: "", parentMobile: "", photoUrl: "" });
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [resetPw, setResetPw] = useState("");
  const [resetPwError, setResetPwError] = useState<string | null>(null);
  const [editUserError, setEditUserError] = useState<string | null>(null);

  // Meal slot capacity
  const [capMessId, setCapMessId] = useState("");
  const [capMeal, setCapMeal] = useState("LUNCH");
  const [capLabel, setCapLabel] = useState("");
  const [capValue, setCapValue] = useState("20");

  const setSecError = (key: string, msg: string | null) => {
    setSectionErrors((prev) => ({ ...prev, [key]: msg }));
    if (msg) setError(msg);
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin", { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Admin access required");
        return;
      }
      setData(json);
      const sv: Record<string, string> = {};
      for (const s of json.settings || []) sv[s.key] = s.value;
      setSettingVals(sv);
      const mc: Record<string, string> = {};
      for (const m of json.messes || []) mc[m.id] = String(m.monthlyCapacity);
      setMessCaps(mc);
      const fc: Record<string, string> = {};
      for (const f of json.facilities || []) fc[f.id] = String(f.capacityPerUnit);
      setFacCaps(fc);
    } catch {
      setError("Could not reach the server. Please refresh.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const post = async (
    payload: Record<string, unknown>,
    okMsg: string,
    sectionKey?: string
  ): Promise<boolean> => {
    setError(null);
    setNotice(null);
    if (sectionKey) setSectionErrors((prev) => ({ ...prev, [sectionKey]: null }));
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = json.error || "Action failed";
        if (sectionKey) setSecError(sectionKey, msg);
        else setError(msg);
        return false;
      }
      setNotice(okMsg);
      await load();
      return true;
    } catch {
      const msg = "Could not reach the server. Please try again.";
      if (sectionKey) setSecError(sectionKey, msg);
      else setError(msg);
      return false;
    }
  };

  const resetDemo = async () => {
    if (!window.confirm("Reset all demo data back to the initial seed state?")) return;
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Reset failed");
        return;
      }
      setNotice("Demo database reset to initial seeded state.");
      await load();
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: {
      name?: string;
      email?: string;
      password?: string;
      roomNo?: string;
      parentMobile?: string;
      phone?: string;
    } = {};
    if (nu.name.trim().length < 2) {
      errs.name = "Full name must be at least 2 characters.";
    }
    if (!nu.email.trim()) {
      errs.email = "Email is required.";
    } else if (!EMAIL_RE.test(nu.email.trim())) {
      errs.email = "Please enter a valid email address.";
    }
    if (!nu.password) {
      errs.password = "Password is required (minimum 8 characters).";
    } else if (nu.password.length < 8) {
      errs.password = "Password must be at least 8 characters.";
    } else if (nu.password.length > 100) {
      errs.password = "Password must be at most 100 characters.";
    }

    const room = nu.roomNo.trim();
    const parentMobile = nu.parentMobile.trim();
    const phone = nu.phone.trim();

    if (nu.role === "STUDENT" && !room) {
      errs.roomNo = "Room number is required for students.";
    } else if (room && !ROOM_NO_RE.test(room)) {
      errs.roomNo = "Room number must contain digits only.";
    }

    if (nu.role === "STUDENT" && !parentMobile) {
      errs.parentMobile = "Parent mobile number is required for students.";
    } else if (parentMobile && !isValidPhone(parentMobile)) {
      errs.parentMobile = "Enter a valid 10-digit parent mobile number.";
    }

    if (phone && !isValidPhone(phone)) {
      errs.phone = "Enter a valid 10-digit phone number.";
    }

    setNuErrors(errs);
    if (Object.keys(errs).length > 0) {
      const firstMsg =
        errs.name ||
        errs.email ||
        errs.password ||
        errs.roomNo ||
        errs.parentMobile ||
        errs.phone ||
        "Please fix the highlighted fields.";
      setSecError("createUser", firstMsg);
      return;
    }

    const ok = await post(
      {
        action: "createUser",
        name: nu.name.trim(),
        email: nu.email.trim(),
        role: nu.role,
        password: nu.password,
        hostelId: nu.hostelId || null,
        messId: nu.messId || null,
        roomNo: nu.roomNo || null,
        rollNo: nu.rollNo || null,
        parentMobile: nu.parentMobile || null,
        phone: nu.phone || null,
      },
      `User ${nu.email.trim()} created.`,
      "createUser"
    );
    if (ok) {
      setNuErrors({});
      setNu({ name: "", email: "", role: "STUDENT", password: "", hostelId: "", messId: "", roomNo: "", rollNo: "", parentMobile: "", phone: "" });
    }
  };

  const handleResetPassword = async (e: React.FormEvent, userId: string, userName: string) => {
    e.preventDefault();
    setResetPwError(null);
    if (!resetPw) {
      setResetPwError("New password is required (minimum 8 characters).");
      return;
    }
    if (resetPw.length < 8) {
      setResetPwError("Password must be at least 8 characters.");
      return;
    }
    if (resetPw.length > 100) {
      setResetPwError("Password must be at most 100 characters.");
      return;
    }

    const ok = await post(
      { action: "updateUserAccount", userId, newPassword: resetPw, reason: "Password reset by admin" },
      `Password reset for ${userName}.`,
      `resetPw:${userId}`
    );
    if (ok) {
      setResetUserId(null);
      setResetPw("");
      setResetPwError(null);
    } else {
      setResetPwError(null);
    }
  };

  const handleImportCsv = async () => {
    const lines = csv
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const dataLines = lines.filter((l, i) => !(i === 0 && l.toLowerCase().includes("email") && l.toLowerCase().startsWith("name,")));
    if (csv.trim().length < 5 || dataLines.length === 0) {
      setSecError("importRoster", "Enter at least one student or staff row below the CSV header.");
      return;
    }
    await post({ action: "importRoster", csv }, "Roster imported.", "importRoster");
  };

  const handleSaveMealCap = async () => {
    if (!capMessId) {
      setSecError("mealCap", "Please select a mess.");
      return;
    }
    if (!capLabel) {
      setSecError("mealCap", "Please select a meal batch.");
      return;
    }
    const parsed = parseIntInRange(capValue, 1, 2000);
    if (parsed === null) {
      setSecError("mealCap", "Capacity must be a whole number between 1 and 2000.");
      return;
    }
    await post(
      { action: "updateMealSlotCapacity", resourceId: `${capMessId}:${capMeal}`, label: capLabel, capacity: parsed },
      "Meal slot capacity updated for all upcoming dates.",
      "mealCap"
    );
  };

  if (loading) return <LoadingState />;
  if (!data) return <ErrorBanner message={error || "Access denied"} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Admin (HCU) Console</h1>
          <p className="text-xs text-muted-foreground">Settings, capacities, roster import, overrides &amp; audit logs</p>
        </div>
        {data.demoMode && (
          <Button variant="destructive" size="sm" onClick={resetDemo}>
            <RotateCcw className="h-4 w-4" /> Reset Demo Data
          </Button>
        )}
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Blocked students */}
      {data.blockedStudents.length > 0 && (
        <Card className="border-amber-500/40">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Sports No-Show Blocks</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.blockedStudents.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 rounded-lg border p-2.5 text-xs">
                <div>
                  <strong>{s.name}</strong> ({s.email})
                  <p className="text-muted-foreground">
                    Blocked until {formatIstDateTime(s.sportsBlockedUntil)} IST
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    post(
                      { action: "liftSportsBlock", studentId: s.id, reason: "Lifted by Admin" },
                      `Restored sports booking for ${s.name}.`
                    )
                  }
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Lift block
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Mess & Sports Capacities */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Mess Capacities</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {sectionErrors.messCap && <ErrorBanner message={sectionErrors.messCap} />}
            {data.messes.map((m) => (
              <div key={m.id} className="flex items-center gap-2 text-xs">
                <span className="flex-1 font-medium">{m.name}</span>
                <Input
                  type="number"
                  min={1}
                  max={2000}
                  value={messCaps[m.id] ?? String(m.monthlyCapacity)}
                  onChange={(e) =>
                    setMessCaps((p) => ({ ...p, [m.id]: e.target.value }))
                  }
                  className="h-8 w-20 text-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const parsed = parseIntInRange(messCaps[m.id] ?? "", 1, 2000);
                    if (parsed === null) {
                      setSecError("messCap", `${m.name}: capacity must be a whole number between 1 and 2000.`);
                      return;
                    }
                    post(
                      { action: "updateMessCapacity", messId: m.id, monthlyCapacity: parsed },
                      `${m.name} capacity updated.`,
                      "messCap"
                    );
                  }}
                >
                  <Save className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Sports Capacities</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {sectionErrors.facCap && <ErrorBanner message={sectionErrors.facCap} />}
            {data.facilities.map((f) => (
              <div key={f.id} className="flex items-center gap-2 text-xs">
                <span className="flex-1 truncate font-medium">{f.name}</span>
                <Input
                  type="number"
                  min={1}
                  max={500}
                  value={facCaps[f.id] ?? String(f.capacityPerUnit)}
                  onChange={(e) =>
                    setFacCaps((p) => ({ ...p, [f.id]: e.target.value }))
                  }
                  className="h-8 w-20 text-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const parsed = parseIntInRange(facCaps[f.id] ?? "", 1, 500);
                    if (parsed === null) {
                      setSecError("facCap", `${f.name}: capacity must be a whole number between 1 and 500.`);
                      return;
                    }
                    post(
                      { action: "updateFacilityCapacity", facilityId: f.id, capacityPerUnit: parsed },
                      `${f.name} capacity updated.`,
                      "facCap"
                    );
                  }}
                >
                  <Save className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Block upcoming sports slot */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Block / Unblock Sports Slots</CardTitle>
          <CardDescription>Blocking notifies affected students and releases their bookings.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {sectionErrors.blockSlot && <ErrorBanner message={sectionErrors.blockSlot} />}
          <Input
            placeholder="Block reason (min 2 chars, e.g., Tournament, Maintenance)"
            value={blockReason}
            onChange={(e) => setBlockReason(e.target.value)}
            className="h-8 text-xs"
          />
          <div className="max-h-56 space-y-1.5 overflow-y-auto">
            {data.sportsSlots.slice(0, 16).map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded border px-2.5 py-1.5 text-xs">
                <span>
                  {s.label} · {formatIstDateTime(s.startsAt)} IST{" "}
                  {s.blocked && <Badge variant="danger">Blocked</Badge>}
                </span>
                <Button
                  size="sm"
                  variant={s.blocked ? "outline" : "destructive"}
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    if (!s.blocked && blockReason.trim().length < 2) {
                      setSecError("blockSlot", "Enter a block reason (at least 2 characters).");
                      return;
                    }
                    post(
                      s.blocked
                        ? { action: "unblockSlot", slotId: s.id }
                        : { action: "blockSlot", slotId: s.id, reason: blockReason.trim() },
                      s.blocked ? "Slot unblocked." : "Slot blocked.",
                      "blockSlot"
                    );
                  }}
                >
                  <Ban className="h-3 w-3" /> {s.blocked ? "Unblock" : "Block"}
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Settings */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">System &amp; Emergency Phone Settings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {sectionErrors.settings && <ErrorBanner message={sectionErrors.settings} />}
          {data.settings.map((s) => (
            <div key={s.key} className="flex flex-col gap-1 border-b pb-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs">
                <p className="font-mono font-semibold">{s.key}</p>
                {s.description && <p className="text-[11px] text-muted-foreground">{s.description}</p>}
              </div>
              <div className="flex gap-1.5">
                <Input
                  value={settingVals[s.key] ?? s.value}
                  onChange={(e) => setSettingVals((p) => ({ ...p, [s.key]: e.target.value }))}
                  className="h-8 w-44 text-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const val = (settingVals[s.key] ?? "").trim();
                    if (val.length > 200) {
                      setSecError("settings", `${s.key}: value must be at most 200 characters.`);
                      return;
                    }
                    post(
                      { action: "updateSetting", key: s.key, value: settingVals[s.key] ?? "" },
                      `Saved ${s.key}.`,
                      "settings"
                    );
                  }}
                >
                  <Save className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Roster Import */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Import Roster (CSV)</CardTitle>
          <CardDescription>
            Columns: name,email,role,hostel,roomNo,rollNo,parentMobile (default password: Password@123)
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {sectionErrors.importRoster && <ErrorBanner message={sectionErrors.importRoster} />}
          <Textarea
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            className="min-h-[100px] font-mono text-xs"
          />
          <Button size="sm" onClick={handleImportCsv}>
            <Upload className="h-4 w-4" /> Import CSV
          </Button>
        </CardContent>
      </Card>

      {/* Users */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Users</CardTitle>
          <CardDescription>Create, edit, reset passwords and deactivate accounts. Every action is audit-logged.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {sectionErrors.createUser && <ErrorBanner message={sectionErrors.createUser} />}

          <form noValidate onSubmit={handleCreateUser} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="space-y-1">
                <Input
                  placeholder="Full name"
                  value={nu.name}
                  onChange={(e) => {
                    setNu((p) => ({ ...p, name: e.target.value }));
                    if (nuErrors.name) setNuErrors((p) => ({ ...p, name: undefined }));
                  }}
                  aria-invalid={Boolean(nuErrors.name)}
                  className={`h-8 text-xs ${nuErrors.name ? "border-sos" : ""}`}
                />
                {nuErrors.name && <p className="text-[11px] text-sos">{nuErrors.name}</p>}
              </div>
              <div className="space-y-1">
                <Input
                  placeholder="Email"
                  type="email"
                  value={nu.email}
                  onChange={(e) => {
                    setNu((p) => ({ ...p, email: e.target.value }));
                    if (nuErrors.email) setNuErrors((p) => ({ ...p, email: undefined }));
                  }}
                  aria-invalid={Boolean(nuErrors.email)}
                  className={`h-8 text-xs ${nuErrors.email ? "border-sos" : ""}`}
                />
                {nuErrors.email && <p className="text-[11px] text-sos">{nuErrors.email}</p>}
              </div>
              <select value={nu.role} onChange={(e) => setNu((p) => ({ ...p, role: e.target.value }))} className="h-8 rounded-md border bg-background px-2 text-xs">
                {["STUDENT", "WARDEN", "SECURITY", "MESS_STAFF", "LAUNDRY_STAFF", "MAINTENANCE", "ADMIN"].map((r) => (
                  <option key={r} value={r}>{r.replaceAll("_", " ")}</option>
                ))}
              </select>
              <div className="space-y-1">
                <Input
                  placeholder="Temp password (min 8)"
                  type="password"
                  value={nu.password}
                  onChange={(e) => {
                    setNu((p) => ({ ...p, password: e.target.value }));
                    if (nuErrors.password) setNuErrors((p) => ({ ...p, password: undefined }));
                  }}
                  aria-invalid={Boolean(nuErrors.password || (nu.password.length > 0 && nu.password.length < 8))}
                  className={`h-8 text-xs ${nuErrors.password || (nu.password.length > 0 && nu.password.length < 8) ? "border-sos" : ""}`}
                />
                {(nuErrors.password || (nu.password.length > 0 && nu.password.length < 8)) && (
                  <p className="text-[11px] text-sos">
                    {nuErrors.password || `Password must be at least 8 characters (${nu.password.length}/8).`}
                  </p>
                )}
              </div>
              <select value={nu.hostelId} onChange={(e) => setNu((p) => ({ ...p, hostelId: e.target.value }))} className="h-8 rounded-md border bg-background px-2 text-xs">
                <option value="">Hostel…</option>
                {data.hostels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
              <select value={nu.messId} onChange={(e) => setNu((p) => ({ ...p, messId: e.target.value }))} className="h-8 rounded-md border bg-background px-2 text-xs">
                <option value="">Mess…</option>
                {data.messes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <div className="space-y-1">
                <Input
                  inputMode="numeric"
                  maxLength={10}
                  placeholder={nu.role === "STUDENT" ? "Room no (digits, required)" : "Room no (digits, optional)"}
                  value={nu.roomNo}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                    setNu((p) => ({ ...p, roomNo: digits }));
                    if (nuErrors.roomNo) setNuErrors((p) => ({ ...p, roomNo: undefined }));
                  }}
                  aria-invalid={Boolean(nuErrors.roomNo)}
                  className={`h-8 text-xs ${nuErrors.roomNo ? "border-sos" : ""}`}
                />
                {nuErrors.roomNo && <p className="text-[11px] text-sos">{nuErrors.roomNo}</p>}
              </div>
              <Input placeholder="Roll no" value={nu.rollNo} onChange={(e) => setNu((p) => ({ ...p, rollNo: e.target.value }))} className="h-8 text-xs" />
              <div className="space-y-1">
                <Input
                  inputMode="numeric"
                  maxLength={10}
                  placeholder={nu.role === "STUDENT" ? "Parent mobile (10 digits)" : "Parent mobile (10 digits, optional)"}
                  type="tel"
                  value={nu.parentMobile}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                    setNu((p) => ({ ...p, parentMobile: digits }));
                    if (nuErrors.parentMobile) setNuErrors((p) => ({ ...p, parentMobile: undefined }));
                  }}
                  aria-invalid={Boolean(nuErrors.parentMobile)}
                  className={`h-8 text-xs ${nuErrors.parentMobile ? "border-sos" : ""}`}
                />
                {nuErrors.parentMobile && <p className="text-[11px] text-sos">{nuErrors.parentMobile}</p>}
              </div>
              <div className="space-y-1">
                <Input
                  inputMode="numeric"
                  maxLength={10}
                  placeholder="Phone (10 digits, optional)"
                  type="tel"
                  value={nu.phone ?? ""}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                    setNu((p) => ({ ...p, phone: digits }));
                    if (nuErrors.phone) setNuErrors((p) => ({ ...p, phone: undefined }));
                  }}
                  aria-invalid={Boolean(nuErrors.phone)}
                  className={`h-8 text-xs ${nuErrors.phone ? "border-sos" : ""}`}
                />
                {nuErrors.phone && <p className="text-[11px] text-sos">{nuErrors.phone}</p>}
              </div>
            </div>
            <Button type="submit" size="sm">
              Add user
            </Button>
          </form>

          <div className="max-h-96 space-y-1.5 overflow-y-auto pt-2">
            {data.users.map((u) => (
              <div key={u.id} className="rounded border px-2.5 py-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-semibold">{u.name}</span>{" "}
                    <span className="text-muted-foreground">{u.email}</span>{" "}
                    <Badge variant="outline">{u.role.replaceAll("_", " ")}</Badge>{" "}
                    {!u.isActive && <Badge variant="danger">Deactivated</Badge>}
                    <p className="text-[11px] text-muted-foreground">
                      {u.hostel?.name ?? "—"} · {u.mess?.name ?? "—"}
                      {u.roomNo ? ` · Room ${u.roomNo}` : ""}
                      {u.rollNo ? ` · ${u.rollNo}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        setEditUserError(null);
                        setResetUserId(null);
                        setEditUserId(editUserId === u.id ? null : u.id);
                        setEu({
                          hostelId: u.hostelId ?? "",
                          messId: u.messId ?? "",
                          roomNo: u.roomNo ?? "",
                          rollNo: u.rollNo ?? "",
                          parentMobile: u.parentMobile ?? "",
                          photoUrl: u.photoUrl ?? "",
                        });
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        setEditUserId(null);
                        setResetPw("");
                        setResetPwError(null);
                        setSectionErrors((p) => ({ ...p, [`resetPw:${u.id}`]: null }));
                        setResetUserId(resetUserId === u.id ? null : u.id);
                      }}
                    >
                      Reset password
                    </Button>
                    <Button
                      size="sm"
                      variant={u.isActive ? "destructive" : "outline"}
                      className="h-7 px-2 text-xs"
                      onClick={() =>
                        post(
                          { action: "updateUserAccount", userId: u.id, isActive: !u.isActive, reason: u.isActive ? "Deactivated by admin" : "Reactivated by admin" },
                          u.isActive ? `${u.name} deactivated.` : `${u.name} reactivated.`,
                          `editUser:${u.id}`
                        )
                      }
                    >
                      {u.isActive ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </div>

                {resetUserId === u.id && (
                  <form
                    noValidate
                    onSubmit={(e) => handleResetPassword(e, u.id, u.name)}
                    className="mt-2 space-y-2 border-t pt-2"
                  >
                    {(resetPwError || sectionErrors[`resetPw:${u.id}`]) && (
                      <ErrorBanner message={resetPwError || sectionErrors[`resetPw:${u.id}`] || ""} />
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        type="password"
                        placeholder={`New password for ${u.email} (min 8 chars)`}
                        value={resetPw}
                        onChange={(e) => {
                          setResetPw(e.target.value);
                          if (resetPwError) setResetPwError(null);
                        }}
                        aria-invalid={Boolean(resetPwError || (resetPw.length > 0 && resetPw.length < 8))}
                        className={`h-8 min-w-[220px] flex-1 text-xs ${resetPwError || (resetPw.length > 0 && resetPw.length < 8) ? "border-sos" : ""}`}
                      />
                      <Button type="submit" size="sm" className="h-8 text-xs">
                        Save password
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                        onClick={() => {
                          setResetUserId(null);
                          setResetPw("");
                          setResetPwError(null);
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                    {resetPw.length > 0 && resetPw.length < 8 && !resetPwError && (
                      <p className="text-[11px] text-sos">
                        Password must be at least 8 characters ({resetPw.length}/8).
                      </p>
                    )}
                  </form>
                )}

                {editUserId === u.id && (
                  <div className="mt-2 space-y-2 border-t pt-2">
                    {(editUserError || sectionErrors[`editUser:${u.id}`]) && (
                      <ErrorBanner message={editUserError || sectionErrors[`editUser:${u.id}`] || ""} />
                    )}
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <select value={eu.hostelId} onChange={(e) => setEu((p) => ({ ...p, hostelId: e.target.value }))} className="h-8 rounded-md border bg-background px-2 text-xs">
                        <option value="">Hostel…</option>
                        {data.hostels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                      </select>
                      <select value={eu.messId} onChange={(e) => setEu((p) => ({ ...p, messId: e.target.value }))} className="h-8 rounded-md border bg-background px-2 text-xs">
                        <option value="">Mess…</option>
                        {data.messes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                      </select>
                      <Input placeholder="Room no" value={eu.roomNo} onChange={(e) => setEu((p) => ({ ...p, roomNo: e.target.value }))} className="h-8 text-xs" />
                      <Input placeholder="Roll no" value={eu.rollNo} onChange={(e) => setEu((p) => ({ ...p, rollNo: e.target.value }))} className="h-8 text-xs" />
                      <Input placeholder="Parent mobile" value={eu.parentMobile} onChange={(e) => setEu((p) => ({ ...p, parentMobile: e.target.value }))} className="h-8 text-xs" />
                      <Input placeholder="Photo URL" value={eu.photoUrl} onChange={(e) => setEu((p) => ({ ...p, photoUrl: e.target.value }))} className="h-8 text-xs" />
                      <Button
                        size="sm"
                        className="h-8 text-xs"
                        onClick={async () => {
                          setEditUserError(null);
                          if (eu.photoUrl && eu.photoUrl.length > 500) {
                            setEditUserError("Photo URL must be at most 500 characters.");
                            return;
                          }
                          const ok = await post(
                            {
                              action: "updateUserAccount",
                              userId: u.id,
                              hostelId: eu.hostelId || null,
                              messId: eu.messId || null,
                              roomNo: eu.roomNo || null,
                              rollNo: eu.rollNo || null,
                              parentMobile: eu.parentMobile || null,
                              photoUrl: eu.photoUrl || null,
                              reason: "Profile edited by admin",
                            },
                            `${u.name} updated.`,
                            `editUser:${u.id}`
                          );
                          if (ok) setEditUserId(null);
                        }}
                      >
                        <Save className="h-3.5 w-3.5" /> Save changes
                      </Button>
                    </div>
                  </div>
                )}

                {sectionErrors[`editUser:${u.id}`] && editUserId !== u.id && (
                  <div className="mt-2">
                    <ErrorBanner message={sectionErrors[`editUser:${u.id}`] || ""} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Venue check-in codes (1 code per court / venue) */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Venue Check-In Codes</CardTitle>
          <CardDescription>
            One check-in code per court or facility. Display these at each venue; codes are never shown in the student app.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {data.venueCodes.map((v) => (
              <div key={v.id} className="rounded-lg border bg-muted/40 p-3 text-center">
                <p className="truncate text-xs font-semibold">{v.venue}</p>
                <p className="mt-1 font-mono text-lg font-bold tracking-widest">
                  {v.checkInCode ?? "—"}
                </p>
                <p className="text-[11px] text-muted-foreground">{v.sport}</p>
              </div>
            ))}
          </div>
          {data.demoMode && (
            <p className="mt-2 text-xs text-muted-foreground">
              Demo venue screen: <a href="/demo/venue-codes" target="_blank" rel="noreferrer" className="font-semibold text-amber-text underline">/demo/venue-codes</a>
            </p>
          )}
        </CardContent>
      </Card>

      {/* Meal slot capacity */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Meal Slot Capacity</CardTitle>
          <CardDescription>
            Applies to all upcoming dates for the chosen mess, meal and batch. Cannot go below booked count.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {sectionErrors.mealCap && <ErrorBanner message={sectionErrors.mealCap} />}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select value={capMessId} onChange={(e) => { setCapMessId(e.target.value); setCapLabel(""); }} className="h-8 rounded-md border bg-background px-2 text-xs">
              <option value="">Mess…</option>
              {data.messes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <select value={capMeal} onChange={(e) => { setCapMeal(e.target.value); setCapLabel(""); }} className="h-8 rounded-md border bg-background px-2 text-xs">
              {["BREAKFAST", "LUNCH", "SNACKS", "DINNER"].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <select value={capLabel} onChange={(e) => setCapLabel(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-xs">
              <option value="">Batch…</option>
              {Array.from(new Set(
                data.mealSlots
                  .filter((s) => s.resourceId === `${capMessId}:${capMeal}` && s.label)
                  .map((s) => s.label as string)
              )).map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
            <Input type="number" min={1} max={2000} value={capValue} onChange={(e) => setCapValue(e.target.value)} className="h-8 w-20 text-xs" />
            <Button size="sm" variant="outline" onClick={handleSaveMealCap}>
              <Save className="h-3.5 w-3.5" /> Save capacity
            </Button>
          </div>
          {capMessId && capLabel && (
            <p className="text-[11px] text-muted-foreground">
              Current: {data.mealSlots.find((s) => s.resourceId === `${capMessId}:${capMeal}` && s.label === capLabel)?.capacity ?? "—"} per batch
            </p>
          )}
        </CardContent>
      </Card>

      {/* Audit Log */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Recent Audit Log</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5 text-xs">
          {data.auditLogs.length === 0 ? (
            <p className="text-muted-foreground">No audit entries yet.</p>
          ) : (
            data.auditLogs.map((l) => (
              <div key={l.id} className="rounded bg-muted/50 px-2.5 py-2">
                <div className="flex justify-between gap-2">
                  <strong>{l.action}</strong>
                  <span className="text-muted-foreground">{formatIstDateTime(l.at)} IST</span>
                </div>
                <p className="text-muted-foreground">
                  {l.actor.name} ({l.actor.role}) · {l.entityType}
                  {l.reason ? ` · "${l.reason}"` : ""}
                </p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
