import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// A registrar's notice: a ruled box in the page's own type.
const alertVariants = cva("w-full rounded-none border px-4 py-3 font-serif text-base leading-snug", {
  variants: {
    variant: {
      default: "border-ink bg-paper text-ink",
      destructive: "border-destructive bg-paper text-ink",
    },
  },
  defaultVariants: {
    variant: "default",
  },
})

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn("font-semibold text-destructive", className)}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn("text-ink", className)}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription }
