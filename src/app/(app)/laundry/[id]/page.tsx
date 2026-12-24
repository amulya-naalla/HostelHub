"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Printer, Star, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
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
        setError(err.error || "Order not found");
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
    const res = await fetch(`/api/laundry/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Action failed");
      return;
    }
    await load();
  };

  if (loading) return <LoadingState />;
  if (!data) return <ErrorBanner message={error || "Not found"} />;

  const o = data.order;
  const isOwner = o.studentId === userId;
  const isStaff = role === "LAUNDRY_STAFF" || role === "ADMIN";
  const curIdx = o.stages.indexOf(o.status);
  const nextStage = curIdx >= 0 && curIdx < o.stages.length - 1 ? o.stages[curIdx + 1] : null;

  return (
    <div className="space-y-4">
      <div className="no-print flex items-center justify-between gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href="/laundry">
            <ArrowLeft className="h-4 w-4" /> Orders
          </Link>
        </Button>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print receipt
          </Button>
          {isOwner && (
            <Button asChild size="sm" variant="ghost">
              <Link href="/complaints">Report problem</Link>
            </Button>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {o.delayed && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>Delayed:</strong> {o.delayReason}
            {o.delayNewDate ? ` · New estimated date: ${o.delayNewDate}` : ""}
          </div>
        </div>
      )}

      {o.countMismatch && !o.mismatchConfirmedAt && (
        <div className="flex flex-col gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <strong>Item count mismatch at pickup:</strong> {o.mismatchNote}
          </div>
          {isOwner && (
            <Button size="sm" onClick={() => act({ action: "confirmMismatch" })}>
              Confirm adjusted count
            </Button>
          )}
        </div>
      )}

      {/* Printable Receipt Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="font-mono text-lg">{o.orderCode}</CardTitle>
              <CardDescription>
                {o.studentName} · {o.hostelName} {o.roomNo ? `Room ${o.roomNo}` : ""} ·{" "}
                {formatIstDateTime(o.createdAt)} IST
              </CardDescription>
            </div>
            <StatusBadge status={o.status} />
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-lg bg-muted/60 p-2.5">
              <strong>Pickup:</strong> {o.pickupDate} · {o.pickupLabel}
            </div>
            <div className="rounded-lg bg-muted/60 p-2.5">
              <strong>Delivery:</strong> {o.deliveryDate} · {o.deliveryLabel}
            </div>
          </div>
          <p>
            <strong>Location:</strong> {o.location}
          </p>
          <div className="flex flex-wrap gap-1.5">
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

          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/70">
                <tr>
                  <th className="p-2 font-semibold">Garment</th>
                  <th className="p-2 font-semibold">Submitted Qty</th>
                  <th className="p-2 font-semibold">Confirmed Qty</th>
                </tr>
              </thead>
              <tbody>
                {o.items.map((it) => (
                  <tr key={it.id} className="border-t">
                    <td className="p-2">{it.garment}</td>
                    <td className="p-2">{it.quantity}</td>
                    <td className="p-2">
                      {isStaff && o.status === "PICKED_UP" ? (
                        <Input
                          type="number"
                          min={0}
                          max={50}
                          value={counts[it.id] ?? it.quantity}
                          onChange={(e) =>
                            setCounts((p) => ({ ...p, [it.id]: Number(e.target.value) || 0 }))
                          }
                          className="h-7 w-16 text-xs"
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
          <p className="text-[11px] text-muted-foreground">
            HostelHub Laundry Receipt — No fees or payments applicable.
          </p>
        </CardContent>
      </Card>

      {/* Pipeline progress */}
      <Card className="no-print">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Order Stages</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-1.5">
          {o.stages.map((st, idx) => (
            <Badge
              key={st}
              variant={
                idx < curIdx ? "success" : idx === curIdx ? "default" : "outline"
              }
            >
              {formatStatusLabel(st)}
            </Badge>
          ))}
        </CardContent>
      </Card>

      {/* Controls */}
      <div className="no-print space-y-3">
        {isStaff && nextStage && o.status !== "CANCELLED" && (
          <Card>
            <CardContent className="space-y-3 p-4">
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
              <div className="flex flex-wrap gap-2 pt-2 border-t">
                <Input
                  placeholder="Delay reason..."
                  value={delayReason}
                  onChange={(e) => setDelayReason(e.target.value)}
                  className="h-8 flex-1 text-xs"
                />
                <Input
                  type="date"
                  value={delayNewDate}
                  onChange={(e) => setDelayNewDate(e.target.value)}
                  className="h-8 w-36 text-xs"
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
            </CardContent>
          </Card>
        )}

        {isOwner && ["PLACED", "CONFIRMED"].includes(o.status) && (
          <Button
            size="sm"
            variant="destructive"
            onClick={() => act({ action: "cancel" })}
          >
            Cancel order (releases slots)
          </Button>
        )}

        {isOwner && o.status === "OUT_FOR_DELIVERY" && (
          <Button size="sm" onClick={() => act({ action: "confirmDelivery" })}>
            <CheckCircle2 className="h-4 w-4" /> Confirm delivery received
          </Button>
        )}

        {isOwner && o.status === "DELIVERED" && !o.rating && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Rate this laundry order</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button key={s} type="button" onClick={() => setRating(s)}>
                    <Star
                      className={`h-5 w-5 ${
                        s <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="Comment (optional)"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  className="h-9 text-xs"
                />
                <Button size="sm" onClick={() => act({ action: "rate", rating, comment })}>
                  Submit
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
