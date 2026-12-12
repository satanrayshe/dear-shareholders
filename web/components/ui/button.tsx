import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { Slot } from "radix-ui"
import { cn } from "@/lib/utils"

// Themed for the report: square, set in the figures face, ink on paper.
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-none font-mono text-[0.8rem] font-medium uppercase tracking-[0.06em] no-underline transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green disabled:cursor-progress disabled:opacity-60",
  {
    variants: {
      variant: {
        default: "border border-ink bg-ink text-paper hover:border-green hover:bg-green disabled:hover:border-ink disabled:hover:bg-ink",
        outline: "border border-ink bg-transparent text-ink hover:bg-ink hover:text-paper",
        ghost: "text-soft hover:bg-ink/8 hover:text-ink",
        link: "h-auto p-0 font-serif text-[1em] font-normal normal-case tracking-normal text-ink underline decoration-ink/45 decoration-1 underline-offset-[0.18em] hover:decoration-ink",
      },
      size: {
        default: "h-12 px-5",
        sm: "h-11 px-3 text-[0.75rem] sm:h-9",
        inline: "",
        icon: "size-11 sm:size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
