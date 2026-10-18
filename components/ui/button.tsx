import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";

const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-[background-color,border-color,color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.97] [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-sm shadow-indigo-500/20 hover:-translate-y-px hover:bg-indigo-600 hover:shadow-md hover:shadow-indigo-500/30",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:-translate-y-px hover:bg-red-600 hover:shadow-md hover:shadow-red-500/25",
        success: "bg-success text-success-foreground shadow-sm hover:-translate-y-px hover:bg-emerald-700 hover:shadow-md hover:shadow-emerald-500/25",
        outline: "border border-border bg-white text-foreground shadow-sm hover:-translate-y-px hover:border-indigo-200 hover:bg-indigo-50/60 hover:text-indigo-700 hover:shadow-md hover:shadow-indigo-500/10",
        secondary: "bg-secondary text-secondary-foreground hover:bg-slate-200/70",
        ghost: "text-muted-foreground hover:bg-slate-100 hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 md:h-9",
        sm: "h-9 rounded-md px-3 text-xs md:h-8",
        lg: "h-11 rounded-xl px-6 text-[15px]",
        icon: "h-10 w-10 md:h-9 md:w-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
