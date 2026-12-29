import { cn } from "@/lib/utils";

export interface LouvreStage {
  key: string;
  label: string;
}

/**
 * LouvreProgress (DESIGN.md section 5):
 * One group of 4 thin vertical fins per stage.
 * Completed = rust, current = amber, future = louvre-future.
 * Always prints the stage name in text below it.
 */
export function LouvreProgress({
  stages,
  currentIndex,
  allCompleted = false,
  note,
  className,
}: {
  stages: LouvreStage[];
  /** 0-based index of the active stage; -1 if none active (e.g. rejected/cancelled) */
  currentIndex: number;
  allCompleted?: boolean;
  /** Optional text note shown beside the summary (e.g. "Rejected: reason" or "Reopened") */
  note?: string;
  className?: string;
}) {
  const safeIdx = Math.min(currentIndex, stages.length - 1);
  const ariaSummary = allCompleted
    ? `Completed: ${stages[stages.length - 1]?.label ?? "Done"}`
    : safeIdx >= 0
    ? `Stage ${safeIdx + 1} of ${stages.length}: ${stages[safeIdx]?.label ?? ""}`
    : note || "Progress";

  return (
    <div className={cn("space-y-1.5", className)}>
      <div
        role="list"
        aria-label={ariaSummary}
        className="flex flex-wrap items-start gap-x-4 gap-y-2"
      >
        {stages.map((stage, idx) => {
          const isCompleted = allCompleted || (safeIdx >= 0 && idx < safeIdx);
          const isCurrent = !allCompleted && idx === safeIdx;
          const finColor = isCompleted
            ? "bg-rust"
            : isCurrent
            ? "bg-amber border border-amber-text dark:border-transparent"
            : "bg-louvre-future";

          return (
            <div
              key={stage.key}
              role="listitem"
              aria-current={isCurrent ? "step" : undefined}
              className="flex flex-col items-start gap-1"
            >
              <div aria-hidden="true" className="flex items-center gap-[3px]">
                {[0, 1, 2, 3].map((fin) => (
                  <span
                    key={fin}
                    className={cn("h-5 w-[4px] rounded-[2px]", finColor)}
                  />
                ))}
              </div>
              <span
                className={cn(
                  "text-xs leading-tight",
                  isCurrent
                    ? "font-semibold text-amber-text"
                    : isCompleted
                    ? "font-medium text-rust-text"
                    : "text-muted-foreground"
                )}
              >
                {stage.label}
              </span>
            </div>
          );
        })}
      </div>
      {note && <p className="text-xs font-medium text-foreground">{note}</p>}
    </div>
  );
}
