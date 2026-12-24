"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, LoadingState, StatusBadge } from "@/components/ui/states";

interface OrderRow {
  id: string;
  orderCode: string;
  status: string;
  studentName: string;
  hostelName: string;
  pickupDate: string;
  deliveryDate: string;
  delayed: boolean;
  countMismatch: boolean;
}

export default function LaundryStaffPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/laundry", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setOrders(d.orders || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Laundry Staff Queue</h1>
        <p className="text-xs text-muted-foreground">Tap an order to confirm pickup counts, advance stage, or flag delays.</p>
      </div>
      {loading ? (
        <LoadingState />
      ) : orders.length === 0 ? (
        <EmptyState title="No laundry orders" />
      ) : (
        <div className="space-y-2">
          {orders.map((o) => (
            <Link key={o.id} href={`/laundry/${o.id}`} className="block">
              <Card className="hover:border-primary/40">
                <CardContent className="p-3.5 text-xs space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-sm font-bold">{o.orderCode}</span>
                      <StatusBadge status={o.status} />
                      {o.delayed && <Badge variant="warning">Delayed</Badge>}
                      {o.countMismatch && <Badge variant="danger">Mismatch</Badge>}
                    </div>
                  </div>
                  <p className="text-muted-foreground">
                    {o.studentName} · {o.hostelName} · Pickup {o.pickupDate} → Delivery {o.deliveryDate}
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
