"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, LoadingState, StatusBadge } from "@/components/ui/states";
import { COMPLAINT_CATEGORY_LABELS } from "@/lib/constants";
import { formatIstDateTime } from "@/lib/time";

interface Ticket {
  id: string;
  title: string;
  category: string;
  status: string;
  hostelName: string;
  upvoteCount: number;
  escalatedToWardenAt: string | null;
  escalatedToAdminAt: string | null;
  createdAt: string;
}

export default function MaintenancePage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/complaints", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setTickets(d.complaints || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Maintenance Queue</h1>
        <p className="text-xs text-muted-foreground">Assigned rooms, civil, electrical &amp; internet tickets</p>
      </div>
      {loading ? (
        <LoadingState />
      ) : tickets.length === 0 ? (
        <EmptyState title="No assigned tickets" />
      ) : (
        <div className="space-y-2">
          {tickets.map((t) => (
            <Link key={t.id} href={`/complaints/${t.id}`} className="block">
              <Card className="hover:border-primary/40">
                <CardContent className="p-3.5 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge status={t.status} />
                    <Badge variant="outline">
                      {COMPLAINT_CATEGORY_LABELS[t.category as keyof typeof COMPLAINT_CATEGORY_LABELS] ?? t.category}
                    </Badge>
                    {t.escalatedToAdminAt && <Badge variant="danger">72h+ Escalated</Badge>}
                    {!t.escalatedToAdminAt && t.escalatedToWardenAt && (
                      <Badge variant="warning">24h+ Escalated</Badge>
                    )}
                    <Badge variant="secondary">{t.upvoteCount} upvotes</Badge>
                  </div>
                  <p className="text-sm font-semibold">{t.title}</p>
                  <p className="text-muted-foreground">
                    {t.hostelName} · {formatIstDateTime(t.createdAt)} IST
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
