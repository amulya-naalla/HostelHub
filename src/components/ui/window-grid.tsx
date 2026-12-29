"use client";

import * as React from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export type WindowState = "free" | "full" | "yours" | "selected" | "ended" | "locked";

export interface WindowSlotItem {
  id: string;
  label: string;
  sublabel?: string;
  state: WindowState;
  ariaLabel: string;
  capacityText?: string;
  disabled?: boolean;
  onSelect?: () => void;
}

const STATE_CLASSES: Record<WindowState, string> = {
  free: "bg-amber text-on-amber border-2 border-amber-text dark:border-transparent hover:opacity-90",
  full: "bg-raised text-muted-foreground border border-border cursor-not-allowed",
  yours: "bg-rust text-white border-[4px] border-foreground hover:opacity-95",
  selected: "bg-amber text-on-amber border-[4px] border-foreground",
  ended: "bg-raised/45 text-muted-foreground/70 border border-border/60 opacity-60 cursor-not-allowed",
  locked: "bg-raised/45 text-muted-foreground/70 border border-border/60 opacity-60 cursor-not-allowed",
};

const STATE_SHORT_TAG: Record<WindowState, string> = {
  free: "Free",
  full: "Full",
  yours: "Yours",
  selected: "Selected",
  ended: "Ended",
  locked: "Locked",
};

export function WindowButton({
  item,
  className,
}: {
  item: WindowSlotItem;
  className?: string;
}) {
  const isDisabled =
    item.disabled ??
    (item.state === "full" || item.state === "ended" || item.state === "locked");

  return (
    <button
      type="button"
      disabled={isDisabled}
      aria-label={item.ariaLabel}
      aria-pressed={item.state === "selected"}
      onClick={item.onSelect}
      className={cn(
        "relative isolate flex min-h-[60px] min-w-[68px] flex-col items-center justify-between overflow-hidden rounded-[2px] px-1.5 py-2 text-center transition-opacity focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber",
        STATE_CLASSES[item.state],
        className
      )}
    >
      {/* Thin vertical mullion down the center of the window */}
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2",
          item.state === "free" || item.state === "selected"
            ? "bg-on-amber/20"
            : item.state === "yours"
            ? "bg-white/25"
            : "bg-border-strong/50"
        )}
      />

      <span className="relative z-10 text-xs font-semibold leading-tight">
        {item.label}
      </span>

      {item.sublabel && item.capacityText ? (
        <span className="relative z-10 flex flex-col items-center gap-0.5 text-[11px] leading-tight">
          <span className="font-medium whitespace-nowrap">{item.sublabel}</span>
          <span className="flex items-center gap-0.5 font-normal opacity-85">
            {item.state === "locked" && (
              <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span>{item.capacityText}</span>
          </span>
        </span>
      ) : (
        <span className="relative z-10 flex items-center gap-0.5 text-[11px] font-medium leading-tight">
          {item.state === "locked" && (
            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
          )}
          <span>{item.capacityText ?? item.sublabel ?? STATE_SHORT_TAG[item.state]}</span>
        </span>
      )}
    </button>
  );
}

export function WindowLegend({
  states = ["free", "full", "yours", "selected", "ended"],
  className,
}: {
  states?: WindowState[];
  className?: string;
}) {
  const META: Record<WindowState, { label: string; swatch: string }> = {
    free: {
      label: "Free",
      swatch: "bg-amber border-2 border-amber-text dark:border-transparent",
    },
    full: {
      label: "Taken / full",
      swatch: "bg-raised border border-border",
    },
    yours: {
      label: "Yours",
      swatch: "bg-rust border-[3px] border-foreground",
    },
    selected: {
      label: "Selected",
      swatch: "bg-amber border-[3px] border-foreground",
    },
    ended: {
      label: "Ended / locked",
      swatch: "bg-raised/45 border border-border/60 opacity-60",
    },
    locked: {
      label: "Locked",
      swatch: "bg-raised/45 border border-border/60 opacity-60",
    },
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground",
        className
      )}
    >
      {states.map((st) => (
        <span key={st} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn("inline-block h-4 w-3.5 rounded-[2px]", META[st].swatch)}
          />
          <span>{META[st].label}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * Wall-framed strip of bookable windows (used for Mess batches and Laundry slots).
 */
export function WindowGrid({
  items,
  legendStates,
  showLegend = true,
  className,
}: {
  items: WindowSlotItem[];
  legendStates?: WindowState[];
  showLegend?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="rounded-xl border-y-[4px] border-window-sill bg-window-wall p-3">
        <div className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap">
          {items.map((item) => (
            <WindowButton
              key={item.id}
              item={item}
              className="sm:min-w-[136px] sm:flex-1 sm:max-w-[180px]"
            />
          ))}
        </div>
      </div>
      {showLegend && <WindowLegend states={legendStates} />}
    </div>
  );
}

export interface WindowMatrixRow {
  id: string;
  label: string;
  sublabel?: string;
  cells: (WindowSlotItem | null)[];
}

/**
 * Sideways-scrollable matrix inside a hostel wall frame with sticky row names
 * (used for Sports booking: rows = courts/tables/grounds, columns = hours).
 */
export function WindowMatrix({
  columns,
  rows,
  showLegend = true,
  className,
}: {
  columns: { key: string; label: string }[];
  rows: WindowMatrixRow[];
  showLegend?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("space-y-3", className)}>
      <div className="isolate overflow-x-auto rounded-xl border-y-[5px] border-window-sill bg-window-wall">
        <table className="w-full min-w-max border-collapse text-left">
          <thead>
            <tr className="border-b border-window-sill">
              <th
                scope="col"
                className="sticky left-0 z-40 min-w-[140px] max-w-[164px] border-r border-window-sill bg-window-wall px-3 py-3 text-xs font-semibold text-muted-foreground shadow-[2px_0_6px_rgba(0,0,0,0.08)] sm:min-w-[152px] sm:px-3.5"
              >
                Facility / court
              </th>
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className="px-2 py-3 text-center text-xs font-semibold text-muted-foreground whitespace-nowrap"
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-window-sill/60">
            {rows.map((row) => (
              <tr key={row.id}>
                <th
                  scope="row"
                  className="sticky left-0 z-30 min-w-[140px] max-w-[164px] border-r border-window-sill bg-window-wall px-3 py-2.5 align-middle shadow-[2px_0_6px_rgba(0,0,0,0.08)] sm:min-w-[152px] sm:px-3.5"
                >
                  <p className="text-sm font-semibold leading-snug text-foreground">
                    {row.label}
                  </p>
                  {row.sublabel && (
                    <p className="text-xs font-normal text-muted-foreground">
                      {row.sublabel}
                    </p>
                  )}
                </th>
                {row.cells.map((cell, colIdx) => (
                  <td key={columns[colIdx]?.key ?? colIdx} className="px-1.5 py-2 align-middle">
                    {cell ? (
                      <WindowButton item={cell} className="w-full min-w-[78px]" />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex min-h-[60px] min-w-[78px] items-center justify-center rounded-[2px] border border-dashed border-window-sill/70 text-xs text-muted-foreground"
                      >
                        —
                      </div>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {showLegend && <WindowLegend />}
    </div>
  );
}
