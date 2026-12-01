import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "inline-flex min-h-11 shrink-0 items-center justify-center gap-[25px] whitespace-nowrap rounded-control border border-forest px-[17px] py-[11px] text-[13px] font-bold transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-forest text-ivory hover:bg-forest-hover",
        destructive:
          "border-destructive bg-destructive text-white hover:bg-destructive/90",
        outline:
          "bg-transparent text-forest hover:bg-lime",
        secondary: "border-lime bg-lime text-forest hover:bg-ivory",
        ghost: "border-transparent bg-transparent text-forest hover:bg-lime",
        link: "border-0 border-b border-forest bg-transparent px-0 text-forest hover:border-orange hover:translate-y-0",
      },
      size: {
        default: "",
        xs: "min-h-8 gap-1 px-2 text-xs",
        sm: "min-h-10 gap-2 px-3",
        lg: "min-h-12 px-6 text-sm",
        icon: "size-11 min-h-0 gap-0 p-0",
        "icon-xs": "size-8 min-h-0 gap-0 p-0",
        "icon-sm": "size-10 min-h-0 gap-0 p-0",
        "icon-lg": "size-12 min-h-0 gap-0 p-0",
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
