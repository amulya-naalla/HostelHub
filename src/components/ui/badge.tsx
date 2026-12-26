import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold leading-normal",
  {
    variants: {
      variant: {
        default: "border-amber-text/30 bg-amber/15 text-amber-text",
        secondary: "border-border bg-raised text-foreground",
        rust: "border-rust/30 bg-rust/15 text-rust-text",
        success: "border-rust/40 bg-rust/15 text-rust-text",
        warning: "border-amber-text/40 bg-amber/15 text-amber-text",
        danger: "border-sos/45 bg-sos/15 text-sos dark:text-foreground",
        outline: "border-border-strong text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
