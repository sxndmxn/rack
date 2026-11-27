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
  children: (payload: P | undefined) => ReactNode
}

function Sheet<P>({ controller, onKeyDown, children }: SheetProps<P>) {
  return (
    <Dialog controller={controller}>
      <DialogBackdrop data-m="sheet-backdrop" />
      <DialogContent<P> data-m="sheet" initialFocus="content" onKeyDown={onKeyDown}>
        {(state) => children(state.payload)}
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
