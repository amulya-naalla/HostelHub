"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import {
  WindowMatrix,
  type WindowMatrixRow,
  type WindowSlotItem,
} from "@/components/ui/window-grid";
import { addDaysToDateString, formatIstDate, formatIstTime, getIstDateString } from "@/lib/time";

interface SportsSlot {
  id: string;
  label: string | null;
  startsAt: string;
  endsAt: string;
  capacity: number;
  bookedCount: number;
  remaining: number;
  blocked: boolean;
  blockReason: string | null;
  checkInCode?: string;
  myBookingId: string | null;
}

interface SportsData {
  date: string;
  sportsBlockedUntil: string | null;
  noShowCount30: number;
  facilities: {
    id: string;
    name: string;
    sport: string;
    type: string;
    capacityPerUnit: number;
    units: {
      id: string;
      name: string;
      slots: SportsSlot[];
    }[];
  }[];
  myBookings: {
    id: string;
    slotId: string;
    label: string | null;
    date: string | null;
    startsAt: string;
    endsAt: string;
    status: string;
    checkedInAt: string | null;
  }[];
}

interface SelectedInfo {
  slot: SportsSlot;
  facilityName: string;
  sport: string;
  unitName: string;
}

export default function SportsPage() {
  const [date, setDate] = useState(getIstDateString());
  const [data, setData] = useState<SportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedFacility, setSelectedFacility] = useState<string>("ALL");
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [checkInCodes, setCheckInCodes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async (targetDate = date) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/sports?date=${encodeURIComponent(targetDate)}`, {
        cache: "no-store",
      });
      if (res.ok) setData(await res.json());
      else setError("Could not load sports slots. Please try again.");
    } catch {
      setError("Could not reach the server. Please refresh.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedSlotId(null);
    load(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const bookSlot = async (slotId: string) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/sports/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slotId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not book slot.");
        return;
      }
      setNotice("Slot booked. Check in with the venue code within 15 minutes of start.");
      setSelectedSlotId(null);
      await load(date);
    } finally {
      setBusy(false);
    }
  };

  const bookingAction = async (bookingId: string, action: "cancel" | "checkIn") => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/sports/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, code: checkInCodes[bookingId] }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Action failed.");
        return;
      }
      setNotice(action === "cancel" ? "Booking cancelled and slot released." : "Checked in.");
      setSelectedSlotId(null);
      await load(date);
    } finally {
      setBusy(false);
    }
  };

  const dates = Array.from({ length: 4 }, (_, i) =>
    addDaysToDateString(getIstDateString(), i)
  );

  // Build one unified WindowMatrix (rows = courts/tables/grounds, columns = hours)
  const { columns, rows, selectedInfo } = useMemo(() => {
    if (!data) {
      return { columns: [], rows: [] as WindowMatrixRow[], selectedInfo: null as SelectedInfo | null };
    }

    const filtered = data.facilities.filter(
      (f) => selectedFacility === "ALL" || f.id === selectedFacility
    );

    const colMap = new Map<string, { key: string; label: string; sortMs: number }>();
    let foundSelected: SelectedInfo | null = null;

    for (const f of filtered) {
      for (const u of f.units) {
        for (const s of u.slots) {
          const timeLabel = formatIstTime(s.startsAt);
          if (!colMap.has(timeLabel)) {
            colMap.set(timeLabel, {
              key: timeLabel,
              label: timeLabel,
              sortMs: new Date(s.startsAt).getTime(),
            });
          }
          if (s.id === selectedSlotId) {
            foundSelected = { slot: s, facilityName: f.name, sport: f.sport, unitName: u.name };
          }
        }
      }
    }

    const sortedCols = Array.from(colMap.values()).sort((a, b) => a.sortMs - b.sortMs);
    const matrixRows: WindowMatrixRow[] = [];

    for (const f of filtered) {
      for (const u of f.units) {
        const slotByTime = new Map<string, SportsSlot>();
        for (const s of u.slots) {
          slotByTime.set(formatIstTime(s.startsAt), s);
        }

        const cells: (WindowSlotItem | null)[] = sortedCols.map((col) => {
          const s = slotByTime.get(col.key);
          if (!s) return null;
          const ended = new Date(s.endsAt).getTime() <= Date.now();
          const mine = Boolean(s.myBookingId);
          const isSelected = s.id === selectedSlotId;
          const state = isSelected
            ? "selected"
            : mine
            ? "yours"
            : s.blocked
            ? "locked"
            : ended
            ? "ended"
            : s.remaining === 0
            ? "full"
            : "free";

          const stateWord =
            state === "selected"
              ? "selected"
              : state === "yours"
              ? "booked by you"
              : state === "locked"
              ? "blocked"
              : state === "ended"
              ? "ended"
              : state === "full"
              ? "full"
              : "free";

          const capText =
            state === "yours"
              ? "Yours"
              : state === "locked"
              ? "Blocked"
              : state === "ended"
              ? "Ended"
              : state === "full"
              ? "Full"
              : s.capacity > 1
              ? `${s.remaining}/${s.capacity}`
              : "Free";

          return {
            id: s.id,
            label: col.label,
            capacityText: s.capacity > 1 ? `${s.remaining}/${s.capacity}` : capText,
            state,
            ariaLabel: `${u.name}, ${col.label}, ${stateWord}${s.capacity > 1 ? `, ${s.remaining} of ${s.capacity} free` : ""}`,
            disabled: state === "ended" || state === "locked" || state === "full",
            onSelect: () =>
              setSelectedSlotId((prev) => (prev === s.id ? null : s.id)),
          };
        });

        matrixRows.push({
          id: u.id,
          label: u.name,
          sublabel:
            f.type === "SHARED_CAPACITY"
              ? `${f.sport} · Cap ${f.capacityPerUnit}`
              : f.sport,
          cells,
        });
      }
    }

    return {
      columns: sortedCols.map((c) => ({ key: c.key, label: c.label })),
      rows: matrixRows,
      selectedInfo: foundSelected,
    };
  }, [data, selectedFacility, selectedSlotId]);

  const panelBody = selectedInfo ? (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-rust-text">{selectedInfo.sport}</p>
          <h2 className="font-display text-2xl font-bold text-foreground">
            {selectedInfo.unitName}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {formatIstDate(date)} · {formatIstTime(selectedInfo.slot.startsAt)} –{" "}
            {formatIstTime(selectedInfo.slot.endsAt)} IST
          </p>
        </div>
        <button
          type="button"
          aria-label="Close slot details"
          onClick={() => setSelectedSlotId(null)}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-border-strong text-foreground hover:bg-raised"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <p className="text-sm text-muted-foreground">
        {selectedInfo.slot.myBookingId
          ? "Booked by you."
          : selectedInfo.slot.capacity > 1
          ? `${selectedInfo.slot.remaining} of ${selectedInfo.slot.capacity} spots free.`
          : "1 spot free."}
      </p>

      {selectedInfo.slot.checkInCode && (
        <div className="rounded-lg border border-border bg-raised/60 px-3.5 py-2.5 text-sm">
          Venue check-in code:{" "}
          <span className="font-mono font-bold text-amber-text">
            {selectedInfo.slot.checkInCode}
          </span>
        </div>
      )}

      {selectedInfo.slot.myBookingId ? (
        <Button
          variant="outline"
          className="w-full"
          disabled={busy}
          onClick={() => bookingAction(selectedInfo.slot.myBookingId!, "cancel")}
        >
          Cancel booking
        </Button>
      ) : (
        <Button
          className="w-full"
          disabled={busy}
          onClick={() => bookSlot(selectedInfo.slot.id)}
        >
          {busy ? "Booking…" : "Book this slot"}
        </Button>
      )}
    </div>
  ) : (
    <div className="space-y-1.5">
      <h2 className="font-display text-xl font-bold text-foreground">No window selected</h2>
      <p className="text-sm text-muted-foreground">
        Tap any lit amber window in the grid to review its time and book it.
      </p>
    </div>
  );

  return (
    <div className="space-y-8">
      <div className="space-y-1.5">
        <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground lg:text-[48px]">
          Pick a lit window.
        </h1>
        <p className="text-sm text-muted-foreground">
          1-hour slots · Up to 3 days ahead · Max 2 upcoming · Cancel up to 1h before
        </p>
      </div>

      {data &&
        data.sportsBlockedUntil &&
        new Date(data.sportsBlockedUntil).getTime() > Date.now() && (
          <ErrorBanner
            message={`Booking blocked until ${formatIstDate(
              data.sportsBlockedUntil.slice(0, 10)
            )} due to 3 no-shows in 30 days.`}
          />
        )}
      {error && <ErrorBanner message={error} />}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-rust/40 bg-rust/10 px-4 py-3 text-sm font-medium text-foreground"
        >
          {notice}
        </p>
      )}

      {/* Day picker */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {dates.map((d) => {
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

      {loading || !data ? (
        <LoadingState label="Loading sports windows…" variant="windows" />
      ) : (
        <div className="space-y-10">
          {/* Facility filter */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setSelectedFacility("ALL");
                setSelectedSlotId(null);
              }}
              aria-pressed={selectedFacility === "ALL"}
              className={`min-h-[44px] shrink-0 rounded-lg border px-4 text-sm transition-colors ${
                selectedFacility === "ALL"
                  ? "border-foreground bg-raised font-semibold text-foreground"
                  : "border-border bg-panel font-medium text-muted-foreground hover:text-foreground"
              }`}
            >
              All facilities
            </button>
            {data.facilities.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setSelectedFacility(f.id);
                  setSelectedSlotId(null);
                }}
                aria-pressed={selectedFacility === f.id}
                className={`min-h-[44px] shrink-0 rounded-lg border px-4 text-sm transition-colors ${
                  selectedFacility === f.id
                    ? "border-foreground bg-raised font-semibold text-foreground"
                    : "border-border bg-panel font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                {f.sport}
              </button>
            ))}
          </div>

          {/* Matrix + side panel on desktop */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px] lg:items-start">
            <div className="min-w-0">
              {rows.length === 0 ? (
                <EmptyState
                  title="No slots available"
                  description="Try picking another day or clearing the facility filter."
                />
              ) : (
                <WindowMatrix columns={columns} rows={rows} />
              )}
            </div>

            <aside className="hidden rounded-xl border border-border-strong bg-panel p-5 lg:sticky lg:top-24 lg:block">
              {panelBody}
            </aside>
          </div>

          {/* Phone bottom sheet when a slot is selected */}
          {selectedInfo && (
            <div
              role="dialog"
              aria-label="Selected slot"
              className="fixed inset-x-0 bottom-[57px] z-40 rounded-t-xl border-t border-border-strong bg-panel p-5 lg:hidden"
            >
              {panelBody}
            </div>
          )}

          {/* My bookings (existing feature preserved) */}
          <section className="space-y-4 border-t border-border pt-8">
            <div>
              <h2 className="font-display text-2xl font-bold text-foreground">
                My bookings
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                No-shows in the last 30 days: {data.noShowCount30}/3
              </p>
            </div>
            {data.myBookings.length === 0 ? (
              <EmptyState
                title="No bookings yet"
                description="Select any lit amber window above to reserve a court, table, or gym hour."
              />
            ) : (
              <div className="divide-y divide-border border-y border-border">
                {data.myBookings.slice(0, 6).map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={b.status} />
                        <span className="text-base font-semibold text-foreground">
                          {b.label}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {b.date} · {formatIstTime(b.startsAt)} – {formatIstTime(b.endsAt)} IST
                      </p>
                    </div>
                    {b.status === "BOOKED" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          placeholder="Venue code"
                          value={checkInCodes[b.id] || ""}
                          onChange={(e) =>
                            setCheckInCodes((p) => ({ ...p, [b.id]: e.target.value }))
                          }
                          className="w-32 font-mono uppercase"
                        />
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => bookingAction(b.id, "checkIn")}
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Check in
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => bookingAction(b.id, "cancel")}
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <p className="flex items-start gap-2 text-xs text-muted-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              All unit counts and capacities except Squash (4 courts) are placeholders editable by Admin.
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
