import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-base font-semibold transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-amber disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        default: "bg-amber text-on-amber hover:opacity-90",
        destructive: "bg-sos text-white hover:opacity-90",
        outline:
          "border border-border-strong bg-transparent text-foreground hover:bg-raised",
        secondary:
          "border border-border-strong bg-transparent text-foreground hover:bg-raised",
        ghost: "text-foreground hover:bg-raised",
        link: "text-amber-text underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-[48px] px-5 py-2.5 text-base",
        sm: "min-h-[44px] px-4 py-2 text-sm",
        lg: "min-h-[48px] px-6 py-3 text-base",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
