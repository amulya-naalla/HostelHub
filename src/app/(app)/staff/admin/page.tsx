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
  messes: { id: string; name: string; monthlyCapacity: number }[];
  facilities: { id: string; name: string; sport: string; capacityPerUnit: number }[];
  settings: { key: string; value: string; description: string | null }[];
  sportsSlots: { id: string; label: string | null; date: string | null; startsAt: string; blocked: boolean; blockReason: string | null }[];
  blockedStudents: { id: string; name: string; email: string; sportsBlockedUntil: string }[];
  auditLogs: { id: string; action: string; entityType: string; reason: string | null; at: string; actor: { name: string; role: string } }[];
}

export default function AdminPage() {
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [csv, setCsv] = useState("name,email,role,hostel,roomNo,rollNo,parentMobile\n");
  const [settingVals, setSettingVals] = useState<Record<string, string>>({});
  const [messCaps, setMessCaps] = useState<Record<string, number>>({});
  const [facCaps, setFacCaps] = useState<Record<string, number>>({});
  const [blockReason, setBlockReason] = useState("Maintenance");

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Admin access required");
        return;
      }
      setData(json);
      const sv: Record<string, string> = {};
      for (const s of json.settings || []) sv[s.key] = s.value;
      setSettingVals(sv);
      const mc: Record<string, number> = {};
      for (const m of json.messes || []) mc[m.id] = m.monthlyCapacity;
      setMessCaps(mc);
      const fc: Record<string, number> = {};
      for (const f of json.facilities || []) fc[f.id] = f.capacityPerUnit;
      setFacCaps(fc);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const post = async (payload: Record<string, unknown>, okMsg: string) => {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Action failed");
      return;
    }
    setNotice(okMsg);
    await load();
  };

  const resetDemo = async () => {
    if (!window.confirm("Reset all demo data back to the initial seed state?")) return;
    setError(null);
    setNotice(null);
    const res = await fetch("/api/demo/reset", { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Reset failed");
      return;
    }
    setNotice("Demo database reset to initial seeded state.");
    await load();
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
            {data.messes.map((m) => (
              <div key={m.id} className="flex items-center gap-2 text-xs">
                <span className="flex-1 font-medium">{m.name}</span>
                <Input
                  type="number"
                  min={1}
                  value={messCaps[m.id] ?? m.monthlyCapacity}
                  onChange={(e) =>
                    setMessCaps((p) => ({ ...p, [m.id]: Number(e.target.value) || 1 }))
                  }
                  className="h-8 w-20 text-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    post(
                      { action: "updateMessCapacity", messId: m.id, monthlyCapacity: messCaps[m.id] },
                      `${m.name} capacity updated.`
                    )
                  }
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
            {data.facilities.map((f) => (
              <div key={f.id} className="flex items-center gap-2 text-xs">
                <span className="flex-1 font-medium truncate">{f.name}</span>
                <Input
                  type="number"
                  min={1}
                  value={facCaps[f.id] ?? f.capacityPerUnit}
                  onChange={(e) =>
                    setFacCaps((p) => ({ ...p, [f.id]: Number(e.target.value) || 1 }))
                  }
                  className="h-8 w-20 text-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    post(
                      { action: "updateFacilityCapacity", facilityId: f.id, capacityPerUnit: facCaps[f.id] },
                      `${f.name} capacity updated.`
                    )
                  }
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
          <Input
            placeholder="Block reason (e.g., Tournament, Maintenance)"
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
                  onClick={() =>
                    post(
                      s.blocked
                        ? { action: "unblockSlot", slotId: s.id }
                        : { action: "blockSlot", slotId: s.id, reason: blockReason },
                      s.blocked ? "Slot unblocked." : "Slot blocked."
                    )
                  }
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
                  onClick={() =>
                    post(
                      { action: "updateSetting", key: s.key, value: settingVals[s.key] },
                      `Saved ${s.key}.`
                    )
                  }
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
          <Textarea
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            className="min-h-[100px] font-mono text-xs"
          />
          <Button
            size="sm"
            onClick={() =>
              post({ action: "importRoster", csv }, "Roster imported.")
            }
          >
            <Upload className="h-4 w-4" /> Import CSV
          </Button>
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
