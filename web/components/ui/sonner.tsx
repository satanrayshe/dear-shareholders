import { Toaster as Sonner, type ToasterProps } from "sonner"

// Notices from the office: ink slips with square corners, no icons.
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      position="top-center"
      className="toaster group"
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-full items-start gap-3 border border-ink bg-ink px-4 py-3 font-serif text-base leading-snug text-paper shadow-none",
          title: "font-medium",
          description: "text-paper/85",
          error: "!border-red !bg-red",
          icon: "hidden",
          content: "min-w-0 flex-1",
          actionButton:
            "shrink-0 cursor-pointer self-center border border-paper/70 px-2.5 py-1.5 font-mono text-[0.75rem] uppercase tracking-[0.06em] text-paper hover:bg-paper hover:text-ink",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
