import * as React from "react"
import * as MenuPrimitive from "@ui-sdk/react/menu"
import { cn } from "cn"

function Menu(props: React.ComponentProps<typeof MenuPrimitive.Menu>) {
  return <MenuPrimitive.Menu {...props} />
}

function MenuTrigger(
  props: React.ComponentProps<typeof MenuPrimitive.MenuTrigger>
) {
  return <MenuPrimitive.MenuTrigger {...props} />
}

function MenuContent({
  className,
  sideOffset = 6,
  align = "start",
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuContent>) {
  return (
    <MenuPrimitive.MenuContent
      sideOffset={sideOffset}
      align={align}
      className={cn(
        "z-50 max-h-80 min-w-56 origin-(--transform-origin) scrollbar-thin overflow-y-auto overscroll-contain scroll-py-1.5 rounded-2xl bg-popover p-1.5 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/5 outline-none duration-100 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:fill-mode-forwards dark:ring-foreground/10",
        className
      )}
      {...props}
    />
  )
}

const itemClassName =
  "flex min-h-8 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-start outline-none select-none focus-visible:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-muted [&_svg]:size-4 [&_svg]:shrink-0"

function MenuItem({
  className,
  destructive,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuItem>) {
  return (
    <MenuPrimitive.MenuItem
      destructive={destructive}
      className={cn(itemClassName, destructive && "text-destructive", className)}
      {...props}
    />
  )
}

function MenuRadioGroup(
  props: React.ComponentProps<typeof MenuPrimitive.MenuRadioGroup>
) {
  return <MenuPrimitive.MenuRadioGroup {...props} />
}

function MenuRadioItem({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuRadioItem>) {
  return (
    <MenuPrimitive.MenuRadioItem
      className={cn(itemClassName, className)}
      {...props}
    />
  )
}

function MenuItemIndicator(
  props: React.ComponentProps<typeof MenuPrimitive.MenuItemIndicator>
) {
  return <MenuPrimitive.MenuItemIndicator {...props} />
}

function MenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuSeparator>) {
  return (
    <MenuPrimitive.MenuSeparator
      className={cn("-mx-1.5 my-1.5 h-px bg-border", className)}
      {...props}
    />
  )
}

export {
  Menu,
  MenuContent,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
}
