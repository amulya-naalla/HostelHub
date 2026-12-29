"use client";

import { useEffect, useState } from "react";
import { Copy, Lock, PauseCircle, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { WindowGrid, type WindowSlotItem } from "@/components/ui/window-grid";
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
      else setError("Could not load mess menu. Please try again.");
    } catch {
      setError("Could not reach the server. Please refresh.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setNotice(null);
    setError(null);
    load(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const callChoice = async (payload: Record<string, unknown>, successMsg: string) => {
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/mess/choice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Action failed. Please try again.");
        return;
      }
      setNotice(successMsg);
      await load(date);
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  };

  const submitFeedback = async (meal: MealType) => {
    const rating = ratings[meal] || 5;
    setError(null);
    setNotice(null);
    try {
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
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not submit feedback.");
        return;
      }
      setNotice("Thanks for your feedback.");
      await load(date);
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  };

  const dateChoices = Array.from({ length: 7 }, (_, i) =>
    addDaysToDateString(getIstDateString(), i)
  );

  return (
    <div className="space-y-8">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground lg:text-[48px]">
            Mess
          </h1>
          <p className="text-sm text-muted-foreground">
            Changes lock at {data?.cutoffHour ?? 21}:00 IST the previous day. No response means eating.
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
          <Copy className="h-4 w-4" aria-hidden="true" />
          Copy to week
        </Button>
      </div>

      {/* Day picker row */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {dateChoices.map((d) => {
          const active = d === date;
          return (
            <button
              key={d}
              type="button"
              onClick={() => setDate(d)}
              aria-pressed={active}
              className={`min-h-[44px] shrink-0 rounded-lg border px-4 text-sm transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber ${
                active
                  ? "border-foreground bg-raised font-semibold text-foreground"
                  : "border-border bg-panel font-medium text-muted-foreground hover:bg-raised/60 hover:text-foreground"
              }`}
            >
              {formatIstDate(d)}
            </button>
          );
        })}
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-rust/40 bg-rust/10 px-4 py-3 text-sm font-medium text-foreground"
        >
          {notice}
        </p>
      )}

      {loading || !data ? (
        <LoadingState label="Loading mess schedule…" variant="windows" />
      ) : (
        <div className="space-y-10">
          {/* Quiet lock & pause notices */}
          {(data.locked || data.isPausedToday) && (
            <div className="space-y-2">
              {data.locked && (
                <p className="flex items-center gap-2 text-sm text-amber-text">
                  <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Meal slot and skip changes for {formatIstDate(date)} are locked (past{" "}
                    {data.cutoffHour}:00 IST cutoff).
                  </span>
                </p>
              )}
              {data.isPausedToday && (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <PauseCircle className="h-4 w-4 shrink-0 text-amber-text" aria-hidden="true" />
                  <span>
                    Your meals are paused on {formatIstDate(date)} and excluded from headcounts.
                  </span>
                </p>
              )}
            </div>
          )}

          {/* Meals as sections separated by 1px dividers */}
          <div className="divide-y divide-border border-y border-border">
            {data.meals.map((m) => {
              const statusText = m.paused
                ? "PAUSED"
                : m.skipped
                ? "SKIPPED"
                : m.selectedSlotId
                ? "BOOKED"
                : "EATING";

              const windowItems: WindowSlotItem[] = m.slots.map((s) => {
                const isMine = m.selectedSlotId === s.id;
                const state = isMine
                  ? "yours"
                  : m.locked || s.blocked
                  ? "locked"
                  : s.remaining === 0
                  ? "full"
                  : "free";
                const stateLabel =
                  state === "yours"
                    ? "booked by you"
                    : state === "locked"
                    ? "locked"
                    : state === "full"
                    ? "full"
                    : "free";
                return {
                  id: s.id,
                  label: s.label ?? "Batch",
                  state,
                  capacityText: `${s.bookedCount}/${s.capacity}`,
                  ariaLabel: `${MEAL_LABELS[m.meal]}, ${s.label ?? "Batch"}, ${stateLabel}, ${s.bookedCount} of ${s.capacity}`,
                  disabled: m.locked || s.blocked || (!isMine && s.remaining === 0),
                  onSelect: () =>
                    callChoice(
                      { action: "pickSlot", date, meal: m.meal, slotId: s.id },
                      `${MEAL_LABELS[m.meal]} slot saved.`
                    ),
                };
              });

              return (
                <section key={m.meal} className="space-y-4 py-7">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-2xl font-bold leading-tight text-foreground">
                        {MEAL_LABELS[m.meal]}
                      </h2>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {m.windowLabel} IST
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {m.paused ? (
                        <StatusBadge status="PAUSED" />
                      ) : m.skipped ? (
                        <span className="text-sm font-semibold text-rust-text">Skipped</span>
                      ) : m.selectedSlotId ? (
                        <span className="text-sm font-semibold text-rust-text">Slot booked</span>
                      ) : (
                        <span className="text-sm text-muted-foreground">Eating (no slot)</span>
                      )}
                      {statusText !== "PAUSED" && (
                        <Button
                          size="sm"
                          variant="outline"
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
                        >
                          {m.skipped ? "Undo skip" : "Skip meal"}
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Plain text menu */}
                  <p className="max-w-3xl text-base leading-relaxed text-muted-foreground">
                    {m.items}
                  </p>

                  {/* Batches as windows */}
                  {!m.paused && windowItems.length > 0 && (
                    <WindowGrid
                      items={windowItems}
                      legendStates={["free", "full", "yours", "locked"]}
                      showLegend={m.meal === "BREAKFAST"}
                    />
                  )}

                  {/* Feedback — rating stars in amber only after meal has started */}
                  {m.feedback ? (
                    <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                      <Star
                        className="h-4 w-4 fill-amber text-amber-text"
                        aria-hidden="true"
                      />
                      <span>
                        Rated {m.feedback.rating}/5
                        {m.feedback.suggestion ? ` — "${m.feedback.suggestion}"` : ""}
                      </span>
                    </p>
                  ) : m.canGiveFeedback ? (
                    <div className="space-y-3 rounded-xl border border-border bg-panel p-4">
                      <p className="text-sm font-semibold text-foreground">Rate this meal</p>
                      <div className="flex flex-wrap items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const activeStar = star <= (ratings[m.meal] || 5);
                          return (
                            <button
                              key={star}
                              type="button"
                              aria-label={`Rate ${star} out of 5`}
                              onClick={() => setRatings((p) => ({ ...p, [m.meal]: star }))}
                              className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-raised focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
                            >
                              <Star
                                className={`h-5 w-5 ${
                                  activeStar
                                    ? "fill-amber text-amber-text"
                                    : "text-muted-foreground"
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Input
                          placeholder="Optional suggestion"
                          value={suggestions[m.meal] || ""}
                          onChange={(e) =>
                            setSuggestions((p) => ({ ...p, [m.meal]: e.target.value }))
                          }
                        />
                        <Button size="default" onClick={() => submitFeedback(m.meal)}>
                          Send feedback
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </section>
              );
            })}
          </div>

          {/* Meal Pause (existing feature preserved) */}
          <section className="space-y-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-foreground">
                Pause meals while away
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Paused dates are automatically excluded from mess headcounts.
              </p>
            </div>
            <form
              noValidate
              className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-panel p-5 sm:grid-cols-4 sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                setError(null);
                if (!pauseStart || !pauseEnd) {
                  setError("Select both start and end dates to pause meals.");
                  return;
                }
                if (pauseEnd < pauseStart) {
                  setError("End date must be on or after the start date.");
                  return;
                }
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
              <div className="space-y-1.5">
                <Label htmlFor="pause-start">Start date</Label>
                <Input
                  id="pause-start"
                  type="date"
                  required
                  value={pauseStart}
                  onChange={(e) => setPauseStart(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pause-end">End date</Label>
                <Input
                  id="pause-end"
                  type="date"
                  required
                  value={pauseEnd}
                  onChange={(e) => setPauseEnd(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pause-reason">Reason (optional)</Label>
                <Input
                  id="pause-reason"
                  placeholder="Going home"
                  value={pauseReason}
                  onChange={(e) => setPauseReason(e.target.value)}
                />
              </div>
              <Button type="submit" variant="outline">
                Pause meals
              </Button>
            </form>

            {data.pauses.length > 0 && (
              <div className="divide-y divide-border border-y border-border">
                {data.pauses.map((p) => (
                  <div
                    key={p.id}
                    className="flex min-h-[56px] items-center justify-between gap-3 py-3 text-sm"
                  >
                    <span className="text-foreground">
                      <span className="font-semibold">{p.startDate}</span> to{" "}
                      <span className="font-semibold">{p.endDate}</span>
                      {p.reason ? (
                        <span className="text-muted-foreground"> — {p.reason}</span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        callChoice({ action: "deletePause", id: p.id }, "Pause removed.")
                      }
                      aria-label={`Remove pause from ${p.startDate} to ${p.endDate}`}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong text-foreground hover:bg-raised"
                    >
                      <Trash2 className="h-4 w-4 text-sos" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Monthly Mess Choice (existing feature preserved) */}
          <section className="space-y-4 border-t border-border pt-8">
            <div>
              <h2 className="font-display text-2xl font-bold text-foreground">
                Monthly mess choice
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Choose Mess A or Mess B. Closes immediately when full.
              </p>
            </div>
            <div className="divide-y divide-border border-y border-border">
              {data.monthlySlots.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div>
                    <p className="text-base font-semibold text-foreground">{s.label}</p>
                    <p className="text-sm text-muted-foreground">
                      {s.bookedCount}/{s.capacity} places filled
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={s.selected ? "outline" : "default"}
                    disabled={!s.selected && s.remaining === 0}
                    onClick={() =>
                      callChoice(
                        { action: "selectMonthlyMess", slotId: s.id },
                        `Selected ${s.label}.`
                      )
                    }
                  >
                    {s.selected ? "Selected" : s.remaining === 0 ? "Full" : "Choose"}
                  </Button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
