"use client"

import {
  createDialogController,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  type DialogController,
} from "@ui-sdk/react/dialog"
import type { KeyboardEventHandler, ReactNode } from "react"

type SheetProps<P> = {
  controller: DialogController<P>
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>
  // Runs when the sheet opens, closes or shows another payload, with what it shows now.
  onShow?: (payload: P | undefined) => void
  // Opens the sheet on first render with this payload, as for a deep link.
  defaultPayload?: P | undefined
  children: (payload: P | undefined) => ReactNode
}

function Sheet<P>({ controller, onKeyDown, onShow, defaultPayload, children }: SheetProps<P>) {
  return (
    <Dialog
      controller={controller}
      defaultOpen={defaultPayload !== undefined}
      onOpenChange={(open) => onShow?.(open ? controller.getPayload() : undefined)}
      onPayloadChange={(payload) => {
        if (controller.isOpen()) onShow?.(payload as P | undefined)
      }}
    >
      <DialogBackdrop data-m="sheet-backdrop" />
      <DialogContent<P> data-m="sheet" initialFocus="content" onKeyDown={onKeyDown}>
        {(state) => children(state.payload ?? defaultPayload)}
      </DialogContent>
    </Dialog>
  )
}

export {
  createDialogController as createSheetController,
  DialogClose as SheetClose,
  DialogTitle as SheetTitle,
  DialogTrigger as SheetTrigger,
  Sheet,
}
export type { DialogController as SheetController, SheetProps }
