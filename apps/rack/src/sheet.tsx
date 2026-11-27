"use client"

import { Dialog, DialogBackdrop, DialogContent, type DialogController } from "@ui-sdk/react/dialog"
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
      <DialogBackdrop />
      <DialogContent<P> initialFocus="content" onKeyDown={onKeyDown}>
        {(state) => children(state.payload ?? defaultPayload)}
      </DialogContent>
    </Dialog>
  )
}

export { Sheet }
