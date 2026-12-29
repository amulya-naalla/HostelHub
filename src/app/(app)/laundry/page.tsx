"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Minus, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { EmptyState, ErrorBanner, LoadingState } from "@/components/ui/states";
import { LouvreProgress, type LouvreStage } from "@/components/ui/louvre-progress";
import { WindowGrid, type WindowSlotItem } from "@/components/ui/window-grid";
import {
  GARMENT_TYPES,
  LAUNDRY_SERVICES,
  LAUNDRY_SERVICE_LABELS,
  LAUNDRY_TREATMENTS,
  LAUNDRY_TREATMENT_LABELS,
} from "@/lib/constants";
import { formatStatusLabel } from "@/lib/utils";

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

function formatSlotDate(dateStr: string | null): string {
  if (!dateStr) return "Slot";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

function extractSlotTime(label: string | null): string | undefined {
  if (!label) return undefined;
  return label.replace(/^(Pickup|Delivery)\s*·\s*/i, "").trim();
}

// Read-only mirror of getApplicableStages in /api/laundry/[id] for list display
// (keeps API routes untouched).
function deriveOrderStages(services: string[]): LouvreStage[] {
  const keys: string[] = ["PLACED", "CONFIRMED", "PICKED_UP"];
  if (services.includes("washing") || services.includes("dry_cleaning")) {
    keys.push("WASHING");
  }
  if (services.includes("drying") || services.includes("washing")) {
    keys.push("DRYING");
  }
  if (services.includes("ironing") || services.includes("steam_pressing")) {
    keys.push("IRONING");
  }
  keys.push("QUALITY_CHECK", "OUT_FOR_DELIVERY", "DELIVERED");
  return keys.map((k) => ({ key: k, label: formatStatusLabel(k) }));
}

export default function LaundryPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [pickupSlots, setPickupSlots] = useState<SlotOpt[]>([]);
  const [deliverySlots, setDeliverySlots] = useState<SlotOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState("STUDENT");
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
      const [meRes, res] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch("/api/laundry", { cache: "no-store" }),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setRole(me.user?.role ?? "STUDENT");
      }
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
        const pSlots: SlotOpt[] = data.pickupSlots || [];
        const dSlots: SlotOpt[] = data.deliverySlots || [];
        setPickupSlots(pSlots);
        setDeliverySlots(dSlots);
        const firstFreePickup = pSlots.find((s) => s.remaining > 0) ?? pSlots[0];
        const nextPickupId = pickupSlotId || firstFreePickup?.id || "";
        const nextPickupDate = pSlots.find((s) => s.id === nextPickupId)?.date ?? "";
        if (!pickupSlotId && nextPickupId) setPickupSlotId(nextPickupId);
        const validDelivery = dSlots.filter((s) => s.date && (!nextPickupDate || s.date > nextPickupDate));
        const stillValid = validDelivery.some((s) => s.id === deliverySlotId);
        if (!stillValid) {
          const firstFreeDelivery = validDelivery.find((s) => s.remaining > 0) ?? validDelivery[0];
          setDeliverySlotId(firstFreeDelivery?.id || "");
        }
      } else {
        setError("Could not load laundry orders. Please try again.");
      }
    } catch {
      setError("Could not reach the server. Please refresh.");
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

  const adjustQty = (idx: number, delta: number) => {
    setItems((p) =>
      p.map((x, i) =>
        i === idx
          ? { ...x, quantity: Math.max(1, Math.min(50, x.quantity + delta)) }
          : x
      )
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (services.length === 0) {
      setError("Select at least one laundry service.");
      return;
    }
    if (items.length === 0) {
      setError("Add at least one garment item.");
      return;
    }
    if (!pickupSlotId) {
      setError("Select a pickup slot.");
      return;
    }
    if (!deliverySlotId) {
      setError("Select a delivery slot.");
      return;
    }
    const selPickup = pickupSlots.find((s) => s.id === pickupSlotId);
    const selDelivery = deliverySlots.find((s) => s.id === deliverySlotId);
    if (selPickup?.date && selDelivery?.date && selDelivery.date <= selPickup.date) {
      setError("Delivery slot must be on the next day or later after your pickup slot.");
      return;
    }
    if (!location.trim()) {
      setError("Enter a pickup and delivery location.");
      return;
    }
    setSubmitting(true);
    try {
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
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not place order.");
        return;
      }
      window.location.href = `/laundry/${json.id}`;
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedPickupDate = pickupSlots.find((s) => s.id === pickupSlotId)?.date ?? null;
  const availableDeliverySlots = selectedPickupDate
    ? deliverySlots.filter((s) => s.date && s.date > selectedPickupDate)
    : deliverySlots;

  const handleSelectPickup = (slot: SlotOpt) => {
    setPickupSlotId(slot.id);
    if (!slot.date) return;
    const validDelivery = deliverySlots.filter((d) => d.date && d.date > slot.date!);
    const stillValid = validDelivery.some((d) => d.id === deliverySlotId && d.remaining > 0);
    if (!stillValid) {
      const next = validDelivery.find((d) => d.remaining > 0) ?? validDelivery[0];
      setDeliverySlotId(next?.id || "");
    }
  };

  const pickupWindows: WindowSlotItem[] = pickupSlots.map((s) => {
    const selected = pickupSlotId === s.id;
    const state = selected ? "selected" : s.remaining === 0 ? "full" : "free";
    const timeText = extractSlotTime(s.label);
    return {
      id: s.id,
      label: formatSlotDate(s.date),
      sublabel: timeText,
      capacityText: s.remaining === 0 ? "Full" : `${s.remaining} left`,
      state,
      ariaLabel: `Pickup ${formatSlotDate(s.date)} ${timeText ?? ""}, ${state === "full" ? "full" : `${s.remaining} left`}`,
      disabled: s.remaining === 0,
      onSelect: () => handleSelectPickup(s),
    };
  });

  const deliveryWindows: WindowSlotItem[] = availableDeliverySlots.map((s) => {
    const selected = deliverySlotId === s.id;
    const state = selected ? "selected" : s.remaining === 0 ? "full" : "free";
    const timeText = extractSlotTime(s.label);
    return {
      id: s.id,
      label: formatSlotDate(s.date),
      sublabel: timeText,
      capacityText: s.remaining === 0 ? "Full" : `${s.remaining} left`,
      state,
      ariaLabel: `Delivery ${formatSlotDate(s.date)} ${timeText ?? ""}, ${state === "full" ? "full" : `${s.remaining} left`}`,
      disabled: s.remaining === 0,
      onSelect: () => setDeliverySlotId(s.id),
    };
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-4xl font-bold leading-[1.05] tracking-[-0.02em] text-foreground lg:text-[48px]">
            Laundry
          </h1>
          <p className="text-sm text-muted-foreground">
            Schedule pickup, track stages and print receipts.
          </p>
        </div>
        {role === "STUDENT" && (
          <Button onClick={() => setShowForm((v) => !v)}>
            {showForm ? (
              <>
                <X className="h-4 w-4" aria-hidden="true" />
                Close form
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" aria-hidden="true" />
                New order
              </>
            )}
          </Button>
        )}
      </div>

      {role === "STUDENT" && showForm && (
        <section className="space-y-6 rounded-xl border border-amber-text/60 bg-panel p-5 dark:border-amber/60">
          <div>
            <h2 className="font-display text-2xl font-bold text-foreground">
              Schedule laundry pickup
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Stages not needed by your selected services are skipped automatically.
            </p>
          </div>
          {error && <ErrorBanner message={error} />}

          <form noValidate onSubmit={submit} className="space-y-6">
            {/* Garments with steppers */}
            <fieldset className="space-y-3 border-t border-border pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <legend className="text-base font-semibold text-foreground">Garments</legend>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setItems((p) => [...p, { garment: "Trousers", quantity: 1 }])}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add garment
                </Button>
              </div>
              <div className="divide-y divide-border border-y border-border">
                {items.map((it, idx) => (
                  <div
                    key={idx}
                    className="flex flex-wrap items-center gap-3 py-3"
                  >
                    <label htmlFor={`garment-${idx}`} className="sr-only">
                      Garment type {idx + 1}
                    </label>
                    <select
                      id={`garment-${idx}`}
                      value={it.garment}
                      onChange={(e) =>
                        setItems((p) =>
                          p.map((x, i) => (i === idx ? { ...x, garment: e.target.value } : x))
                        )
                      }
                      className="min-h-[44px] flex-1 min-w-[140px] rounded-lg border border-border-strong bg-background px-3 text-sm text-foreground focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber"
                    >
                      {GARMENT_TYPES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>

                    {/* Quantity stepper */}
                    <div className="inline-flex items-center rounded-lg border border-border-strong bg-background">
                      <button
                        type="button"
                        aria-label={`Decrease ${it.garment} quantity`}
                        onClick={() => adjustQty(idx, -1)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-l-lg text-foreground hover:bg-raised"
                      >
                        <Minus className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <span
                        aria-live="polite"
                        className="min-w-[36px] text-center font-mono text-sm font-semibold text-foreground"
                      >
                        {it.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase ${it.garment} quantity`}
                        onClick={() => adjustQty(idx, 1)}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-r-lg text-foreground hover:bg-raised"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    {items.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove ${it.garment}`}
                        onClick={() => setItems((p) => p.filter((_, i) => i !== idx))}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong text-sos hover:bg-raised"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </fieldset>

            {/* Services */}
            <fieldset className="space-y-3 border-t border-border pt-5">
              <legend className="text-base font-semibold text-foreground">Services</legend>
              <div className="flex flex-wrap gap-2">
                {LAUNDRY_SERVICES.map((s) => {
                  const active = services.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleArr(services, s, setServices)}
                      className={`min-h-[44px] rounded-lg border px-4 text-sm font-semibold transition-colors ${
                        active
                          ? "border-amber-text bg-amber text-on-amber dark:border-amber"
                          : "border-border-strong bg-transparent text-foreground hover:bg-raised"
                      }`}
                    >
                      {LAUNDRY_SERVICE_LABELS[s]}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Treatments */}
            <fieldset className="space-y-3 border-t border-border pt-5">
              <legend className="text-base font-semibold text-foreground">
                Treatments (optional)
              </legend>
              <div className="flex flex-wrap gap-2">
                {LAUNDRY_TREATMENTS.map((t) => {
                  const active = treatments.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleArr(treatments, t, setTreatments)}
                      className={`min-h-[44px] rounded-lg border px-4 text-sm font-semibold transition-colors ${
                        active
                          ? "border-foreground bg-raised text-foreground"
                          : "border-border-strong bg-transparent text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {LAUNDRY_TREATMENT_LABELS[t]}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Pickup & delivery slots as windows */}
            <div className="space-y-5 border-t border-border pt-5">
              <div className="space-y-2">
                <Label>Pickup slot</Label>
                {pickupWindows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No pickup slots available.</p>
                ) : (
                  <WindowGrid
                    items={pickupWindows}
                    legendStates={["free", "selected", "full"]}
                  />
                )}
              </div>
              <div className="space-y-2">
                <Label>Delivery slot</Label>
                {selectedPickupDate && (
                  <p className="text-xs text-muted-foreground">
                    Delivery is available from the next day after your selected pickup ({formatSlotDate(selectedPickupDate)}) onward.
                  </p>
                )}
                {deliveryWindows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No delivery slots available after this pickup date. Choose an earlier pickup slot.
                  </p>
                ) : (
                  <WindowGrid
                    items={deliveryWindows}
                    showLegend={false}
                  />
                )}
              </div>
            </div>

            {/* Location & instructions */}
            <div className="grid grid-cols-1 gap-4 border-t border-border pt-5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ldr-loc">Pickup and delivery location</Label>
                <Input
                  id="ldr-loc"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ldr-inst">Special instructions (optional)</Label>
                <Textarea
                  id="ldr-inst"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Wash white shirts separately"
                  className="min-h-[72px]"
                />
              </div>
            </div>

            {error && <ErrorBanner message={error} />}
            <Button type="submit" disabled={submitting}>
              {submitting ? "Placing order…" : "Place laundry order"}
            </Button>
          </form>
        </section>
      )}

      {!showForm && error && <ErrorBanner message={error} />}

      {loading ? (
        <LoadingState label="Loading laundry orders…" />
      ) : orders.length === 0 ? (
        <EmptyState
          title="No laundry orders yet"
          description={
            role === "STUDENT"
              ? "Select New order to reserve pickup and delivery windows."
              : "Student laundry orders will appear here once placed."
          }
          action={
            role === "STUDENT" ? (
              <Button onClick={() => setShowForm(true)}>New order</Button>
            ) : undefined
          }
        />
      ) : (
        <div className="divide-y divide-border border-y border-border">
          {orders.map((o) => {
            const stages = deriveOrderStages(o.services);
            const curIdx = stages.findIndex((st) => st.key === o.status);
            const isCancelled = o.status === "CANCELLED";
            const isDelivered = o.status === "DELIVERED";
            return (
              <Link
                key={o.id}
                href={`/laundry/${o.id}`}
                className="block space-y-3 py-5 transition-colors hover:bg-panel/60 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[-3px] focus-visible:outline-amber"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="font-mono text-base font-bold text-foreground">
                      {o.orderCode}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {o.items.reduce((a, i) => a + i.quantity, 0)} items · Pickup{" "}
                      {o.pickupDate} · Delivery {o.deliveryDate}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    {o.delayed && (
                      <span className="inline-flex items-center gap-1 text-amber-text">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        Delayed
                      </span>
                    )}
                    {o.countMismatch && (
                      <span className="text-sos">Count mismatch</span>
                    )}
                  </div>
                </div>

                <LouvreProgress
                  stages={stages}
                  currentIndex={isCancelled ? -1 : curIdx >= 0 ? curIdx : 0}
                  allCompleted={isDelivered}
                  note={isCancelled ? "Cancelled." : undefined}
                />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
