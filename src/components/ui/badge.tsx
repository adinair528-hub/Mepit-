import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot as SlotPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

// Adapted from the 21st.dev catalog component "Badge" (id 3560 — ReUI / sean0205, MIT),
// retrieved with `npx 21st find 3560` (catalog path: search -> get_component). The retrieval
// output was truncated at 80 lines right before the variant block, so variant values are
// completed against this project's tokens (globals.css defines no --destructive-foreground;
// the destructive variant therefore uses the tinted style already established by
// button.tsx:18-19). The official install `npx 21st add sean0205/badge-2` was attempted and
// fails on this machine with `spawn npx ENOENT` (Windows) — see docs/MASTER_STATE.md.

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  asChild?: boolean
}

const badgeVariants = cva(
  "inline-flex items-center justify-center border border-transparent font-medium rounded-md px-2 py-0.5 text-xs focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2 [&_svg]:-ms-px [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground border-transparent",
        secondary: "bg-secondary text-secondary-foreground border-transparent",
        destructive: "bg-destructive/10 text-destructive border-destructive/30",
        outline: "border-input bg-background text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
)

export function Badge({ className, variant, asChild, ...props }: BadgeProps) {
  const Comp = asChild ? SlotPrimitive.Slot : "div"
  return <Comp className={cn(badgeVariants({ variant }), className)} {...props} />
}
