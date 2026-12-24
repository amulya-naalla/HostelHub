"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { addDaysToDateString, formatIstDate, formatIstTime, getIstDateString } from "@/lib/time";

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
      slots: {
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
      }[];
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

export default function SportsPage() {
  const [date, setDate] = useState(getIstDateString());
  const [data, setData] = useState<SportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedFacility, setSelectedFacility] = useState<string>("ALL");
  const [checkInCodes, setCheckInCodes] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async (targetDate = date) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/sports?date=${encodeURIComponent(targetDate)}`, {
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

  const bookSlot = async (slotId: string) => {
    setError(null);
    setNotice(null);
    const res = await fetch("/api/sports/book", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slotId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not book slot");
      return;
    }
    setNotice("Slot booked! Check in with the venue code within 15 minutes of start.");
    await load(date);
  };

  const bookingAction = async (bookingId: string, action: "cancel" | "checkIn") => {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/sports/bookings/${bookingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, code: checkInCodes[bookingId] }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Action failed");
      return;
    }
    setNotice(action === "cancel" ? "Booking cancelled and slot released." : "Checked in!");
    await load(date);
  };

  const dates = Array.from({ length: 4 }, (_, i) =>
    addDaysToDateString(getIstDateString(), i)
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Sports &amp; Gym Booking</h1>
        <p className="text-xs text-muted-foreground">
          1-hour slots · Up to 3 days ahead · Max 2 upcoming · Cancel up to 1h before
        </p>
      </div>

      {data && data.sportsBlockedUntil && new Date(data.sportsBlockedUntil).getTime() > Date.now() && (
        <ErrorBanner
          message={`Booking blocked until ${formatIstDate(data.sportsBlockedUntil.slice(0, 10))} due to 3 no-shows in 30 days.`}
        />
      )}
      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {/* Date picker */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {dates.map((d) => (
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

      {loading || !data ? (
        <LoadingState />
      ) : (
        <>
          {/* My upcoming & recent bookings */}
          {data.myBookings.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">My Bookings</CardTitle>
                <CardDescription>
                  No-shows (last 30 days): {data.noShowCount30}/3
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.myBookings.slice(0, 6).map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-col gap-2 rounded-lg border p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={b.status} />
                        <span className="font-semibold">{b.label}</span>
                      </div>
                      <p className="mt-0.5 text-muted-foreground">
                        {b.date} · {formatIstTime(b.startsAt)} – {formatIstTime(b.endsAt)} IST
                      </p>
                    </div>
                    {b.status === "BOOKED" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Input
                          placeholder="Venue code"
                          value={checkInCodes[b.id] || ""}
                          onChange={(e) =>
                            setCheckInCodes((p) => ({ ...p, [b.id]: e.target.value }))
                          }
                          className="h-8 w-28 text-xs uppercase"
                        />
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => bookingAction(b.id, "checkIn")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Check in
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => bookingAction(b.id, "cancel")}
                        >
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Facility selector */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedFacility("ALL")}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${
                selectedFacility === "ALL"
                  ? "border-primary bg-primary/10 text-primary"
                  : "bg-card"
              }`}
            >
              All facilities
            </button>
            {data.facilities.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFacility(f.id)}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium ${
                  selectedFacility === f.id
                    ? "border-primary bg-primary/10 text-primary"
                    : "bg-card"
                }`}
              >
                {f.sport}
              </button>
            ))}
          </div>

          <div className="space-y-4">
            {data.facilities
              .filter((f) => selectedFacility === "ALL" || f.id === selectedFacility)
              .map((f) => (
                <Card key={f.id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <CardTitle>{f.name}</CardTitle>
                      <Badge variant="outline">
                        {f.type === "SHARED_CAPACITY"
                          ? `Cap ${f.capacityPerUnit}/slot`
                          : `${f.units.length} unit(s)`}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {f.units.map((u) => (
                      <div key={u.id} className="space-y-1.5">
                        <p className="text-xs font-semibold text-muted-foreground">{u.name}</p>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {u.slots.map((s) => {
                            const ended = new Date(s.endsAt).getTime() <= Date.now();
                            const mine = Boolean(s.myBookingId);
                            return (
                              <button
                                key={s.id}
                                type="button"
                                disabled={ended || s.blocked || mine || s.remaining === 0}
                                onClick={() => bookSlot(s.id)}
                                className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                                  mine
                                    ? "border-emerald-500 bg-emerald-500/10"
                                    : s.blocked
                                    ? "border-amber-500/40 bg-amber-500/5 opacity-75"
                                    : s.remaining === 0 || ended
                                    ? "opacity-50"
                                    : "bg-card hover:border-primary hover:bg-primary/5"
                                }`}
                              >
                                <span className="font-semibold">
                                  {formatIstTime(s.startsAt)}
                                </span>
                                <span className="text-[11px] text-muted-foreground">
                                  {s.blocked ? (
                                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                                      <Ban className="h-3 w-3" /> Blocked
                                    </span>
                                  ) : mine ? (
                                    "Booked by you"
                                  ) : ended ? (
                                    "Ended"
                                  ) : s.remaining === 0 ? (
                                    "Full"
                                  ) : (
                                    `${s.remaining}/${s.capacity} free`
                                  )}
                                </span>
                                {s.checkInCode && (
                                  <span className="mt-0.5 font-mono text-[10px] text-primary">
                                    Code: {s.checkInCode}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ))}
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <AlertTriangle className="h-3.5 w-3.5" />
            All unit counts and capacities except Squash (4 courts) are placeholders editable by Admin.
          </p>
        </>
      )}
    </div>
  );
}
