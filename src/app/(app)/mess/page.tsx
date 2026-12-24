"use client";

import { useEffect, useState } from "react";
import {
  Copy,
  PauseCircle,
  Star,
  Trash2,
  Lock,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, LoadingState } from "@/components/ui/states";
import { MEAL_LABELS, type MealType } from "@/lib/constants";
import { addDaysToDateString, formatIstDate, getIstDateString } from "@/lib/time";

interface MealData {
  meal: MealType;
  windowLabel: string;
  items: string;
  slots: {
    id: string;
    label: string | null;
    capacity: number;
    bookedCount: number;
    remaining: number;
    blocked: boolean;
  }[];
  selectedSlotId: string | null;
  skipped: boolean;
  paused: boolean;
  locked: boolean;
  started: boolean;
  canGiveFeedback: boolean;
  feedback: { rating: number; suggestion: string | null } | null;
}

interface MessResponse {
  date: string;
  today: string;
  cutoffHour: number;
  locked: boolean;
  isPausedToday: boolean;
  activeMessId: string;
  myMessId: string | null;
  messes: { id: string; name: string; monthlyCapacity: number }[];
  meals: MealData[];
  pauses: { id: string; startDate: string; endDate: string; reason: string | null }[];
  monthlySlots: {
    id: string;
    messId: string;
    label: string | null;
    month: string | null;
    capacity: number;
    bookedCount: number;
    remaining: number;
    selected: boolean;
  }[];
}

export default function MessPage() {
  const [date, setDate] = useState(getIstDateString());
  const [data, setData] = useState<MessResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pauseStart, setPauseStart] = useState(addDaysToDateString(getIstDateString(), 1));
  const [pauseEnd, setPauseEnd] = useState(addDaysToDateString(getIstDateString(), 2));
  const [pauseReason, setPauseReason] = useState("");
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [suggestions, setSuggestions] = useState<Record<string, string>>({});

  const load = async (targetDate = date) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/mess?date=${encodeURIComponent(targetDate)}`, {
        cache: "no-store",
      });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const callChoice = async (payload: Record<string, unknown>, successMsg: string) => {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/mess/choice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Action failed");
      return;
    }
    setNotice(successMsg);
    await load(date);
  };

  const submitFeedback = async (meal: MealType) => {
    const rating = ratings[meal] || 5;
    setError(null);
    setNotice(null);
    const res = await fetch("/api/mess/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date,
        meal,
        rating,
        suggestion: suggestions[meal] || undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not submit feedback");
      return;
    }
    setNotice("Thanks for your feedback!");
    await load(date);
  };

  const dateChoices = Array.from({ length: 7 }, (_, i) =>
    addDaysToDateString(getIstDateString(), i)
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Mess</h1>
          <p className="text-xs text-muted-foreground">
            Changes lock at {data?.cutoffHour ?? 21}:00 IST the previous day · No response means eating
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            callChoice(
              { action: "copyWeek", sourceDate: date },
              "Copied available meal preferences to the next 6 days."
            )
          }
        >
          <Copy className="h-3.5 w-3.5" /> Copy to week
        </Button>
      </div>

      {/* Date strip */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {dateChoices.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDate(d)}
            className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-medium transition ${
              d === date
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card hover:bg-accent"
            }`}
          >
            {formatIstDate(d)}
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {loading || !data ? (
        <LoadingState />
      ) : (
        <>
          {data.locked && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
              <Lock className="h-4 w-4 shrink-0" />
              Meal slot &amp; skip changes for {formatIstDate(date)} are locked (past {data.cutoffHour}:00 IST cutoff).
            </div>
          )}

          {data.isPausedToday && (
            <div className="flex items-center gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-blue-800 dark:text-blue-200">
              <PauseCircle className="h-4 w-4 shrink-0" />
              Your meals are paused on {formatIstDate(date)} — excluded from mess headcounts.
            </div>
          )}

          {/* Meals */}
          <div className="space-y-3">
            {data.meals.map((m) => (
              <Card key={m.meal}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle>{MEAL_LABELS[m.meal]}</CardTitle>
                      <CardDescription>{m.windowLabel} IST</CardDescription>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {m.paused ? (
                        <Badge variant="secondary">Paused</Badge>
                      ) : m.skipped ? (
                        <Badge variant="danger">
                          <XCircle className="mr-1 h-3 w-3" /> Skipped
                        </Badge>
                      ) : m.selectedSlotId ? (
                        <Badge variant="success">
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Slot booked
                        </Badge>
                      ) : (
                        <Badge variant="outline">Eating (no slot)</Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="rounded-lg bg-muted/60 p-2.5 text-xs leading-relaxed">
                    {m.items}
                  </p>

                  {!m.paused && (
                    <div className="flex flex-wrap gap-2">
                      {m.slots.map((s) => {
                        const selected = m.selectedSlotId === s.id;
                        return (
                          <Button
                            key={s.id}
                            size="sm"
                            variant={selected ? "default" : "outline"}
                            disabled={m.locked || (!selected && s.remaining === 0)}
                            onClick={() =>
                              callChoice(
                                { action: "pickSlot", date, meal: m.meal, slotId: s.id },
                                `${MEAL_LABELS[m.meal]} slot saved.`
                              )
                            }
                            className="h-auto py-1.5 text-xs"
                          >
                            {s.label} ({s.bookedCount}/{s.capacity})
                          </Button>
                        );
                      })}
                      <Button
                        size="sm"
                        variant={m.skipped ? "secondary" : "destructive"}
                        disabled={m.locked}
                        onClick={() =>
                          callChoice(
                            {
                              action: m.skipped ? "unskip" : "skip",
                              date,
                              meal: m.meal,
                            },
                            m.skipped ? "Meal restored." : "Meal skipped."
                          )
                        }
                        className="h-auto py-1.5 text-xs"
                      >
                        {m.skipped ? "Undo skip" : "Skip meal"}
                      </Button>
                    </div>
                  )}

                  {/* Feedback */}
                  {m.feedback ? (
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      Rated {m.feedback.rating}/5
                      {m.feedback.suggestion ? ` — "${m.feedback.suggestion}"` : ""}
                    </div>
                  ) : m.canGiveFeedback ? (
                    <div className="rounded-lg border bg-card p-2.5 space-y-2">
                      <p className="text-xs font-medium">Rate this meal</p>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setRatings((p) => ({ ...p, [m.meal]: star }))}
                            className="p-1"
                          >
                            <Star
                              className={`h-5 w-5 ${
                                star <= (ratings[m.meal] || 5)
                                  ? "fill-amber-400 text-amber-400"
                                  : "text-muted-foreground"
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <Input
                          placeholder="Optional suggestion..."
                          value={suggestions[m.meal] || ""}
                          onChange={(e) =>
                            setSuggestions((p) => ({ ...p, [m.meal]: e.target.value }))
                          }
                          className="h-8 text-xs"
                        />
                        <Button size="sm" onClick={() => submitFeedback(m.meal)}>
                          Send
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Meal Pause */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pause Meals (Away from Campus)</CardTitle>
              <CardDescription>
                Paused dates are automatically excluded from mess headcounts.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form
                className="grid grid-cols-1 gap-2 sm:grid-cols-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  callChoice(
                    {
                      action: "pause",
                      startDate: pauseStart,
                      endDate: pauseEnd,
                      reason: pauseReason,
                    },
                    "Meals paused for selected range."
                  );
                }}
              >
                <Input
                  type="date"
                  required
                  value={pauseStart}
                  onChange={(e) => setPauseStart(e.target.value)}
                />
                <Input
                  type="date"
                  required
                  value={pauseEnd}
                  onChange={(e) => setPauseEnd(e.target.value)}
                />
                <Input
                  placeholder="Reason (optional)"
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                />
                <Button type="submit" size="sm">
                  Pause
                </Button>
              </form>
              {data.pauses.length > 0 && (
                <div className="space-y-1.5">
                  {data.pauses.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-xs"
                    >
                      <span>
                        <strong>{p.startDate}</strong> to <strong>{p.endDate}</strong>
                        {p.reason ? ` — ${p.reason}` : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          callChoice({ action: "deletePause", id: p.id }, "Pause removed.")
                        }
                        className="text-red-600 hover:opacity-80"
                        aria-label="Remove pause"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Monthly Mess Choice */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Monthly Mess Choice</CardTitle>
              <CardDescription>
                Choose Mess A or Mess B. Protected by atomic capacity checks — closes immediately when full.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {data.monthlySlots.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-lg border p-3"
                >
                  <div className="text-xs">
                    <p className="font-semibold">{s.label}</p>
                    <p className="text-muted-foreground">
                      {s.bookedCount}/{s.capacity} places filled
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={s.selected ? "default" : "outline"}
                    disabled={!s.selected && s.remaining === 0}
                    onClick={() =>
                      callChoice(
                        { action: "selectMonthlyMess", slotId: s.id },
                        `Selected ${s.label}`
                      )
                    }
                  >
                    {s.selected ? "Selected" : s.remaining === 0 ? "Full" : "Choose"}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
