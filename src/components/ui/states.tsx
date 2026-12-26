import { AlertCircle, Inbox } from "lucide-react";
import { Badge } from "./badge";
import { formatStatusLabel } from "@/lib/utils";

export function LoadingState({
  label = "Loading…",
  variant = "rows",
}: {
  label?: string;
  variant?: "rows" | "windows";
}) {
  return (
    <div role="status" aria-label={label} className="space-y-3 py-4">
      <span className="sr-only">{label}</span>
      {variant === "windows" ? (
        <div className="rounded-xl border border-window-sill bg-window-wall p-4">
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className="h-14 rounded-[2px] border border-border bg-raised"
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-panel">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2.5 p-5">
              <div className="h-4 w-32 rounded-[2px] bg-raised" />
              <div className="h-5 w-3/4 rounded-[2px] bg-raised" />
              <div className="h-3.5 w-1/2 rounded-[2px] bg-raised" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-xl border border-border bg-panel px-5 py-8 text-left">
      <Inbox className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
      <p className="text-base font-semibold text-foreground">{title}</p>
      {description && (
        <p className="max-w-lg text-sm text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-lg border border-sos/50 bg-sos/10 px-4 py-3 text-sm text-foreground"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-sos" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = status.toUpperCase();
  let variant: "default" | "secondary" | "rust" | "success" | "warning" | "danger" | "outline" =
    "outline";
  if (
    [
      "APPROVED",
      "RETURNED",
      "RESOLVED",
      "CLOSED",
      "DELIVERED",
      "CHECKED_IN",
      "COMPLETED",
      "BOOKED",
    ].includes(s)
  ) {
    variant = "rust";
  } else if (
    [
      "OUT",
      "PENDING",
      "PENDING_WARDEN",
      "AWAITING_PARENT",
      "AWAITING_STUDENT",
      "ONGOING",
      "PICKED_UP",
      "WASHING",
      "DRYING",
      "IRONING",
      "QUALITY_CHECK",
      "OUT_FOR_DELIVERY",
      "ACKNOWLEDGED",
      "ACCEPTED",
      "UNDER_REVIEW",
      "REQUESTED",
      "PLACED",
      "CONFIRMED",
      "IN",
    ].includes(s)
  ) {
    variant = "warning";
  } else if (
    ["REJECTED", "REOPENED", "ACTIVE", "NO_SHOW", "BLOCKED_CANCELLED"].includes(s)
  ) {
    variant = "danger";
  } else if (["CANCELLED", "EXPIRED"].includes(s)) {
    variant = "secondary";
  }
  return <Badge variant={variant}>{formatStatusLabel(status)}</Badge>;
}
