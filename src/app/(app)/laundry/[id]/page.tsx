"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, Printer, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import { LouvreProgress } from "@/components/ui/louvre-progress";
import { LAUNDRY_SERVICE_LABELS, LAUNDRY_TREATMENT_LABELS } from "@/lib/constants";
import { formatIstDateTime } from "@/lib/time";
import { formatStatusLabel } from "@/lib/utils";

interface OrderDetail {
  order: {
    id: string;
    orderCode: string;
    status: string;
    studentId: string;
    studentName: string;
    rollNo: string | null;
    roomNo: string | null;
    hostelName: string;
    pickupDate: string;
    pickupLabel: string | null;
    deliveryDate: string;
    deliveryLabel: string | null;
    location: string;
    instructions: string | null;
    services: string[];
    treatments: string[];
    stages: string[];
    delayed: boolean;
    delayReason: string | null;
    delayNewDate: string | null;
    countMismatch: boolean;
    mismatchNote: string | null;
    mismatchConfirmedAt: string | null;
    deliveredConfirmedAt: string | null;
    items: { id: string; garment: string; quantity: number; confirmedQuantity: number | null }[];
    rating: { rating: number; comment: string | null } | null;
    createdAt: string;
  };
  events: { id: string; toStatus: string; note: string | null; at: string }[];
}

export default function LaundryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<OrderDetail | null>(null);
  const [role, setRole] = useState("STUDENT");
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [delayReason, setDelayReason] = useState("");
  const [delayNewDate, setDelayNewDate] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [meRes, oRes] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch(`/api/laundry/${id}`, { cache: "no-store" }),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setRole(me.user?.role ?? "STUDENT");
        setUserId(me.user?.id ?? "");
      }
      if (!oRes.ok) {
        const err = await oRes.json();
        setError(err.error || "Order not found.");
        return;
      }
      const json: OrderDetail = await oRes.json();
      setData(json);
      const map: Record<string, number> = {};
      for (const it of json.order.items) {
        map[it.id] = it.confirmedQuantity ?? it.quantity;
      }
      setCounts(map);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const act = async (payload: Record<string, unknown>) => {
    setError(null);
    if (payload.action === "setDelay" && !String(payload.delayReason ?? "").trim()) {
      setError("Please enter a delay reason before flagging a delay.");
      return;
    }
    try {
      const res = await fetch(`/api/laundry/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Action failed.");
        return;
      }
      await load();
    } catch {
      setError("Could not reach the server. Please try again.");
    }
  };

  if (loading) return <LoadingState label="Loading laundry order…" />;
  if (!data) return <ErrorBanner message={error || "Order not found."} />;

  const o = data.order;
  const isOwner = o.studentId === userId;
  const isStaff = role === "LAUNDRY_STAFF" || role === "ADMIN";
  const curIdx = o.stages.indexOf(o.status);
  const nextStage = curIdx >= 0 && curIdx < o.stages.length - 1 ? o.stages[curIdx + 1] : null;
  const louvreStages = o.stages.map((st) => ({
    key: st,
    label: formatStatusLabel(st),
  }));

  return (
    <div className="space-y-8">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href="/laundry">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All orders
          </Link>
        </Button>
        <div className="flex flex-wrap gap-2">
          {["OUT_FOR_DELIVERY", "DELIVERED"].includes(o.status) && (
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              Print receipt
            </Button>
          )}
          {isOwner && (
            <Button asChild size="sm" variant="ghost">
              <Link href={`/complaints?order=${o.id}`}>Report problem</Link>
            </Button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {o.delayed && (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-text/50 bg-panel px-4 py-3 text-sm text-foreground dark:border-amber/60">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-text"
            aria-hidden="true"
          />
          <div>
            <span className="font-semibold text-amber-text">Delayed:</span> {o.delayReason}
            {o.delayNewDate ? ` · New estimated date: ${o.delayNewDate}` : ""}
          </div>
        </div>
      )}

      {o.countMismatch && !o.mismatchConfirmedAt && (
        <div className="flex flex-col gap-3 rounded-lg border border-sos/50 bg-sos/10 p-4 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-semibold">Item count mismatch at pickup:</span>{" "}
            {o.mismatchNote}
          </div>
          {isOwner && (
            <Button size="sm" onClick={() => act({ action: "confirmMismatch" })}>
              Confirm adjusted count
            </Button>
          )}
        </div>
      )}

      {/* Printable Receipt */}
      <section className="space-y-5 rounded-xl border border-border bg-panel p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="font-mono text-2xl font-bold text-foreground lg:text-3xl">
              {o.orderCode}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {o.studentName} · {o.hostelName}
              {o.roomNo ? `, Room ${o.roomNo}` : ""} · {formatIstDateTime(o.createdAt)} IST
            </p>
          </div>
          <StatusBadge status={o.status} />
        </div>

        <div className="no-print border-y border-border py-4">
          <LouvreProgress
            stages={louvreStages}
            currentIndex={o.status === "CANCELLED" ? -1 : curIdx >= 0 ? curIdx : 0}
            allCompleted={o.status === "DELIVERED"}
            note={o.status === "CANCELLED" ? "Cancelled." : undefined}
          />
        </div>

        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground">Pickup</dt>
            <dd className="font-medium text-foreground">
              {o.pickupDate} · {o.pickupLabel}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Delivery</dt>
            <dd className="font-medium text-foreground">
              {o.deliveryDate} · {o.deliveryLabel}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Location</dt>
            <dd className="font-medium text-foreground">{o.location}</dd>
          </div>
        </dl>

        {o.instructions && (
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">Instructions:</span>{" "}
            {o.instructions}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {o.services.map((s) => (
            <Badge key={s} variant="default">
              {LAUNDRY_SERVICE_LABELS[s as keyof typeof LAUNDRY_SERVICE_LABELS] ?? s}
            </Badge>
          ))}
          {o.treatments.map((t) => (
            <Badge key={t} variant="secondary">
              {LAUNDRY_TREATMENT_LABELS[t as keyof typeof LAUNDRY_TREATMENT_LABELS] ?? t}
            </Badge>
          ))}
        </div>

        <div className="overflow-x-auto border-y border-border">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-3 pr-4 font-semibold">Garment</th>
                <th className="py-3 px-4 font-semibold">Submitted qty</th>
                <th className="py-3 pl-4 font-semibold">Confirmed qty</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {o.items.map((it) => (
                <tr key={it.id}>
                  <td className="py-3 pr-4 text-foreground">{it.garment}</td>
                  <td className="py-3 px-4 font-mono text-foreground">{it.quantity}</td>
                  <td className="py-3 pl-4 font-mono text-foreground">
                    {isStaff && o.status === "PICKED_UP" ? (
                      <Input
                        type="number"
                        min={0}
                        max={50}
                        aria-label={`Confirmed quantity for ${it.garment}`}
                        value={counts[it.id] ?? it.quantity}
                        onChange={(e) =>
                          setCounts((p) => ({
                            ...p,
                            [it.id]: Number(e.target.value) || 0,
                          }))
                        }
                        className="w-20"
                      />
                    ) : (
                      it.confirmedQuantity ?? "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-muted-foreground">
          HostelHub laundry receipt.
        </p>
      </section>

      {/* Controls */}
      <div className="no-print space-y-4">
        {isStaff && nextStage && o.status !== "CANCELLED" && (
          <section className="space-y-4 rounded-xl border border-border bg-panel p-5">
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => act({ action: "advance", toStatus: nextStage })}
              >
                Advance to {formatStatusLabel(nextStage)}
              </Button>
              {o.status === "PICKED_UP" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    act({
                      action: "confirmCounts",
                      confirmedItems: o.items.map((it) => ({
                        id: it.id,
                        confirmedQuantity: counts[it.id] ?? it.quantity,
                      })),
                    })
                  }
                >
                  Confirm pickup counts
                </Button>
              )}
            </div>
            <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row">
              <Input
                placeholder="Delay reason"
                value={delayReason}
                onChange={(e) => setDelayReason(e.target.value)}
                className="flex-1"
              />
              <Input
                type="date"
                value={delayNewDate}
                onChange={(e) => setDelayNewDate(e.target.value)}
                className="sm:w-44"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  act({ action: "setDelay", delayReason, delayNewDate })
                }
              >
                Flag delay
              </Button>
            </div>
          </section>
        )}

        {isOwner && ["PLACED", "CONFIRMED"].includes(o.status) && (
          <Button
            variant="destructive"
            onClick={() => act({ action: "cancel" })}
          >
            Cancel order (releases slots)
          </Button>
        )}

        {isOwner && o.status === "OUT_FOR_DELIVERY" && (
          <Button onClick={() => act({ action: "confirmDelivery" })}>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Confirm delivery received
          </Button>
        )}

        {isOwner && o.status === "DELIVERED" && !o.rating && (
          <section className="space-y-3 rounded-xl border border-border bg-panel p-5">
            <h2 className="font-display text-xl font-bold text-foreground">
              Rate this laundry order
            </h2>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-label={`Rate ${s} out of 5`}
                  onClick={() => setRating(s)}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-raised"
                >
                  <Star
                    className={`h-5 w-5 ${
                      s <= rating
                        ? "fill-amber text-amber-text"
                        : "text-muted-foreground"
                    }`}
                  />
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                placeholder="Comment (optional)"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <Button onClick={() => act({ action: "rate", rating, comment })}>
                Submit rating
              </Button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
