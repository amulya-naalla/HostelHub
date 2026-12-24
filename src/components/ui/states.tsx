import { Loader2, AlertCircle, Inbox } from "lucide-react";
import { Badge } from "./badge";
import { formatStatusLabel } from "@/lib/utils";

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-muted-foreground">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <p className="text-sm">{label}</p>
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
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-card/50 px-4 py-10 text-center">
      <Inbox className="h-7 w-7 text-muted-foreground" />
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="max-w-xs text-xs text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const s = status.toUpperCase();
  let variant: "default" | "secondary" | "success" | "warning" | "danger" = "default";
  if (
    ["APPROVED", "RETURNED", "RESOLVED", "CLOSED", "DELIVERED", "CHECKED_IN", "COMPLETED", "OUT"].includes(s)
  ) {
    variant = s === "OUT" ? "warning" : "success";
  } else if (
    ["PENDING", "PENDING_WARDEN", "AWAITING_PARENT", "AWAITING_STUDENT", "ONGOING", "PICKED_UP", "WASHING", "DRYING", "IRONING", "QUALITY_CHECK", "OUT_FOR_DELIVERY", "ACKNOWLEDGED", "ACCEPTED", "UNDER_REVIEW", "REQUESTED", "PLACED", "CONFIRMED"].includes(s)
  ) {
    variant = ["AWAITING_PARENT", "AWAITING_STUDENT", "PENDING_WARDEN", "REQUESTED"].includes(s)
      ? "warning"
      : "default";
  } else if (
    ["REJECTED", "CANCELLED", "EXPIRED", "REOPENED", "ACTIVE", "NO_SHOW", "BLOCKED_CANCELLED"].includes(s)
  ) {
    variant = s === "CANCELLED" || s === "EXPIRED" ? "secondary" : "danger";
  }
  return <Badge variant={variant}>{formatStatusLabel(status)}</Badge>;
}
