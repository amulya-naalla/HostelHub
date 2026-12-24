"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, X, Trash2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { EmptyState, ErrorBanner, LoadingState, StatusBadge } from "@/components/ui/states";
import {
  GARMENT_TYPES,
  LAUNDRY_SERVICES,
  LAUNDRY_SERVICE_LABELS,
  LAUNDRY_TREATMENTS,
  LAUNDRY_TREATMENT_LABELS,
} from "@/lib/constants";

interface SlotOpt {
  id: string;
  date: string | null;
  label: string | null;
  remaining: number;
}

interface OrderRow {
  id: string;
  orderCode: string;
  status: string;
  pickupDate: string;
  deliveryDate: string;
  delayed: boolean;
  countMismatch: boolean;
  services: string[];
  items: { garment: string; quantity: number }[];
}

export default function LaundryPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [pickupSlots, setPickupSlots] = useState<SlotOpt[]>([]);
  const [deliverySlots, setDeliverySlots] = useState<SlotOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [services, setServices] = useState<string[]>(["washing", "drying", "folding"]);
  const [treatments, setTreatments] = useState<string[]>([]);
  const [items, setItems] = useState<{ garment: string; quantity: number }[]>([
    { garment: "Shirt", quantity: 2 },
    { garment: "T-Shirt", quantity: 3 },
  ]);
  const [pickupSlotId, setPickupSlotId] = useState("");
  const [deliverySlotId, setDeliverySlotId] = useState("");
  const [location, setLocation] = useState("Hostel Ground Floor Lobby");
  const [instructions, setInstructions] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/laundry", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
        setPickupSlots(data.pickupSlots || []);
        setDeliverySlots(data.deliverySlots || []);
        if (!pickupSlotId && data.pickupSlots?.[0]) setPickupSlotId(data.pickupSlots[0].id);
        if (!deliverySlotId && data.deliverySlots?.[3])
          setDeliverySlotId(data.deliverySlots[3].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleArr = (arr: string[], val: string, setter: (v: string[]) => void) => {
    setter(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/laundry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pickupSlotId,
        deliverySlotId,
        location,
        instructions,
        services,
        treatments,
        items,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || "Could not place order");
      return;
    }
    window.location.href = `/laundry/${json.id}`;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Laundry</h1>
          <p className="text-xs text-muted-foreground">
            Schedule pickup, track stages &amp; download printable receipt (no fees)
          </p>
        </div>
        <Button size="sm" onClick={() => setShowForm((v) => !v)}>
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? "Close" : "New order"}
        </Button>
      </div>

      {showForm && (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle>Schedule Laundry Pickup</CardTitle>
            <CardDescription>Stages not needed by chosen services are skipped automatically.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error && <ErrorBanner message={error} />}
            <form onSubmit={submit} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Services</Label>
                <div className="flex flex-wrap gap-1.5">
                  {LAUNDRY_SERVICES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleArr(services, s, setServices)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium ${
                        services.includes(s)
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-card"
                      }`}
                    >
                      {LAUNDRY_SERVICE_LABELS[s]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Treatments (optional)</Label>
                <div className="flex flex-wrap gap-1.5">
                  {LAUNDRY_TREATMENTS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleArr(treatments, t, setTreatments)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium ${
                        treatments.includes(t)
                          ? "border-primary bg-primary/15 text-primary"
                          : "bg-card"
                      }`}
                    >
                      {LAUNDRY_TREATMENT_LABELS[t]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Garments</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setItems((p) => [...p, { garment: "Trousers", quantity: 1 }])}
                  >
                    + Add garment
                  </Button>
                </div>
                {items.map((it, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={it.garment}
                      onChange={(e) =>
                        setItems((p) =>
                          p.map((x, i) => (i === idx ? { ...x, garment: e.target.value } : x))
                        )
                      }
                      className="h-9 flex-1 rounded-lg border bg-card px-2.5 text-xs"
                    >
                      {GARMENT_TYPES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      value={it.quantity}
                      onChange={(e) =>
                        setItems((p) =>
                          p.map((x, i) =>
                            i === idx ? { ...x, quantity: Number(e.target.value) || 1 } : x
                          )
                        )
                      }
                      className="h-9 w-20 text-xs"
                    />
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                        className="text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Pickup Slot</Label>
                  <select
                    value={pickupSlotId}
                    onChange={(e) => setPickupSlotId(e.target.value)}
                    className="h-10 w-full rounded-lg border bg-card px-2.5 text-xs"
                  >
                    {pickupSlots.map((s) => (
                      <option key={s.id} value={s.id} disabled={s.remaining === 0}>
                        {s.date} — {s.label} ({s.remaining} free)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Delivery Slot</Label>
                  <select
                    value={deliverySlotId}
                    onChange={(e) => setDeliverySlotId(e.target.value)}
                    className="h-10 w-full rounded-lg border bg-card px-2.5 text-xs"
                  >
                    {deliverySlots.map((s) => (
                      <option key={s.id} value={s.id} disabled={s.remaining === 0}>
                        {s.date} — {s.label} ({s.remaining} free)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <Label>Pickup / Delivery Location</Label>
                <Input required value={location} onChange={(e) => setLocation(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Special Instructions (optional)</Label>
                <Textarea
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="e.g., Wash white shirts separately"
                  className="min-h-[60px]"
                />
              </div>

              <Button type="submit">Place Laundry Order</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {loading ? (
        <LoadingState />
      ) : orders.length === 0 ? (
        <EmptyState title="No laundry orders yet" description="Place your first order to reserve pickup & delivery slots." />
      ) : (
        <div className="space-y-2.5">
          {orders.map((o) => (
            <Link key={o.id} href={`/laundry/${o.id}`} className="block">
              <Card className="transition hover:border-primary/40">
                <CardContent className="space-y-1.5 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm font-bold">{o.orderCode}</span>
                      <StatusBadge status={o.status} />
                      {o.delayed && (
                        <Badge variant="warning">
                          <AlertTriangle className="mr-1 h-3 w-3" /> Delayed
                        </Badge>
                      )}
                      {o.countMismatch && <Badge variant="danger">Count mismatch</Badge>}
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {o.items.reduce((a, i) => a + i.quantity, 0)} items · Pickup {o.pickupDate} · Delivery {o.deliveryDate}
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
