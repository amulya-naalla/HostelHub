"use client";

import { useEffect, useState } from "react";
import { Star, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, LoadingState } from "@/components/ui/states";
import { MEAL_LABELS, type MealType } from "@/lib/constants";
import { getIstDateString } from "@/lib/time";

interface StaffSummary {
  date: string;
  messId: string;
  messes: { id: string; name: string }[];
  summary: {
    meal: MealType;
    menuItems: string;
    totalStudents: number;
    pausedCount: number;
    skippedCount: number;
    expectedEating: number;
    slottedCount: number;
    noSlotChosen: number;
    avgRating: number | null;
    feedbackCount: number;
    suggestions: { id: string; rating: number; suggestion: string | null }[];
    slots: { id: string; label: string | null; bookedCount: number; capacity: number }[];
  }[];
}

export default function MessStaffPage() {
  const [date, setDate] = useState(getIstDateString());
  const [messId, setMessId] = useState("");
  const [data, setData] = useState<StaffSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [mealErrors, setMealErrors] = useState<Record<string, string | null>>({});

  const load = async (targetDate = date, targetMess = messId) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ date: targetDate });
      if (targetMess) qs.set("messId", targetMess);
      const res = await fetch(`/api/mess/staff?${qs.toString()}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Access denied");
        return;
      }
      setData(json);
      if (!messId) setMessId(json.messId);
      const map: Record<string, string> = {};
      for (const s of json.summary || []) {
        map[s.meal] = s.menuItems;
      }
      setEdits(map);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(date, messId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, messId]);

  const saveMenu = async (meal: MealType) => {
    if (!data) return;
    setError(null);
    setNotice(null);
    setMealErrors((p) => ({ ...p, [meal]: null }));
    if (!(edits[meal] || "").trim()) {
      const msg = `${MEAL_LABELS[meal]} menu items cannot be empty.`;
      setMealErrors((p) => ({ ...p, [meal]: msg }));
      setError(msg);
      return;
    }
    try {
      const res = await fetch("/api/mess/staff", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messId: data.messId,
          date,
          meal,
          items: edits[meal] || "",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = json.error || "Failed to save menu";
        setMealErrors((p) => ({ ...p, [meal]: msg }));
        setError(msg);
        return;
      }
      setNotice(`${MEAL_LABELS[meal]} menu updated.`);
    } catch {
      const msg = "Could not reach the server. Please try again.";
      setMealErrors((p) => ({ ...p, [meal]: msg }));
      setError(msg);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Mess Staff Dashboard</h1>
        <p className="text-xs text-muted-foreground">
          Expected headcounts = Total − Paused − Skipped · No response counts as eating
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-44"
        />
        {data && (
          <select
            value={data.messId}
            onChange={(e) => setMessId(e.target.value)}
            className="h-10 rounded-lg border bg-card px-3 text-sm"
          >
            {data.messes.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {loading || !data ? (
        <LoadingState />
      ) : (
        <div className="space-y-4">
          {data.summary.map((s) => (
            <Card key={s.meal}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>{MEAL_LABELS[s.meal]}</CardTitle>
                    <CardDescription>
                      Total {s.totalStudents} − Paused {s.pausedCount} − Skipped {s.skippedCount} ={" "}
                      <strong>{s.expectedEating} expected</strong>
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="default" className="text-xs">
                      Expected: {s.expectedEating}
                    </Badge>
                    {s.avgRating !== null && (
                      <Badge variant="warning">
                        <Star className="mr-1 h-3 w-3 fill-current" />
                        {s.avgRating} ({s.feedbackCount})
                      </Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  {s.slots.map((sl) => (
                    <div key={sl.id} className="rounded-lg border bg-muted/40 p-2">
                      <p className="font-medium truncate">{sl.label}</p>
                      <p className="text-sm font-bold">{sl.bookedCount}</p>
                    </div>
                  ))}
                  <div className="rounded-lg border border-dashed p-2">
                    <p className="font-medium">No slot chosen</p>
                    <p className="text-sm font-bold">{s.noSlotChosen}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {mealErrors[s.meal] && <ErrorBanner message={mealErrors[s.meal] || ""} />}
                  <Textarea
                    value={edits[s.meal] || ""}
                    onChange={(e) => setEdits((p) => ({ ...p, [s.meal]: e.target.value }))}
                    placeholder="Edit menu items..."
                    className="min-h-[64px] text-xs"
                  />
                  <Button size="sm" variant="outline" onClick={() => saveMenu(s.meal)}>
                    <Save className="h-3.5 w-3.5" /> Save menu
                  </Button>
                </div>

                {s.suggestions.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold">Suggestions</p>
                    {s.suggestions.map((sg) => (
                      <p key={sg.id} className="rounded bg-muted px-2.5 py-1.5 text-xs">
                        <strong>{sg.rating}★:</strong> {sg.suggestion}
                      </p>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
