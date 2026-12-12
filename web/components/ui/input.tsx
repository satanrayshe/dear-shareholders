import * as React from "react"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 rounded-none border border-ink bg-white px-3 font-mono text-base text-ink outline-none selection:bg-ink selection:text-paper placeholder:text-soft/80 disabled:cursor-progress disabled:bg-muted",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green",
        "aria-invalid:border-destructive aria-invalid:focus-visible:outline-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
