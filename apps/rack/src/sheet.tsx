"use client"

import { Dialog, DialogBackdrop, DialogContent, type DialogController } from "@ui-sdk/react/dialog"
import type { KeyboardEventHandler, ReactNode } from "react"

type SheetProps<P> = {
  controller: DialogController<P>
  onKeyDown?: KeyboardEventHandler<HTMLDivElement>
  // Runs when the sheet opens, closes or shows another payload, with what it shows now.
  onShow?: (payload: P | undefined) => void
  // A view with onShow controls the selected piece through its URL.
  selected?: P | undefined
  children: (payload: P | undefined) => ReactNode
}

function Sheet<P>({ controller, onKeyDown, onShow, selected, children }: SheetProps<P>) {
  return (
    <Dialog
      controller={controller}
      {...(onShow ? { open: selected !== undefined } : {})}
      onOpenChange={(open) => onShow?.(open ? controller.getPayload() : undefined)}
      onPayloadChange={(payload) => {
        if (controller.isOpen()) onShow?.(payload as P | undefined)
      }}
    >
      <DialogBackdrop />
      <DialogContent<P> initialFocus="content" onKeyDown={onKeyDown}>
        {(state) => children(onShow ? selected : state.payload)}
      </DialogContent>
    </Dialog>
  )
}

export { Sheet }
