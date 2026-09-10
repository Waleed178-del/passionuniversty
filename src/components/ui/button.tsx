import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline:
          "border border-input bg-background shadow-sm hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        /*
         * Brand Identity Manual buttons (public site). Primary lifts 1px on
         * hover and settles on press; motion is disabled for reduced-motion.
         */
        brand:
          "rounded-lg bg-brand text-white shadow-[var(--shadow-brand-sm)] transition-[background-color,transform,box-shadow] hover:bg-brand-deep hover:shadow-[var(--shadow-brand-md)] motion-safe:hover:-translate-y-px active:translate-y-0 active:bg-brand-pressed focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2",
        brandRed:
          "rounded-lg bg-crimson text-white shadow-[var(--shadow-brand-sm)] hover:bg-crimson-deep focus-visible:ring-2 focus-visible:ring-crimson/40 focus-visible:ring-offset-2",
        brandOutline:
          "rounded-lg border-2 border-brand-ink bg-transparent text-brand-ink hover:bg-brand hover:text-white focus-visible:ring-2 focus-visible:ring-brand/40 focus-visible:ring-offset-2",
        brandInverse:
          "rounded-lg border-2 border-white/80 bg-transparent text-white hover:bg-white hover:text-brand focus-visible:ring-2 focus-visible:ring-white/60",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        /* Manual spec: 0.75rem 1.75rem padding, 1rem label. */
        cta: "h-auto px-7 py-3 text-base font-semibold",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
