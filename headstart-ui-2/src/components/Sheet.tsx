import type { ReactNode } from 'react'
import { CloseIcon } from './Icons'

interface SheetProps {
  open: boolean
  onClose: () => void
  title: string
  eyebrow?: string
  children: ReactNode
}

/**
 * Right-docked drawer on desktop (md and up), full-width bottom sheet on
 * mobile — matches the Figma's "How we calculated this" / "Retrieval
 * evidence" panels while staying usable with one thumb on a phone.
 */
export function Sheet({ open, onClose, title, eyebrow, children }: SheetProps) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex justify-end md:items-stretch" role="dialog" aria-modal="true">
      <button
        aria-label="Close panel"
        onClick={onClose}
        className="absolute inset-0 bg-black/30"
      />
      <div
        className="relative flex max-h-[90vh] w-full flex-col rounded-t-2xl bg-white shadow-xl
          md:max-h-none md:h-full md:w-[420px] md:rounded-none
          mt-auto md:mt-0 animate-[slideUp_0.2s_ease-out] md:animate-none"
      >
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4">
          <div>
            {eyebrow && <p className="text-xs text-gray-400">{eyebrow}</p>}
            <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100"
            aria-label="Close"
          >
            <CloseIcon width={18} height={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  )
}
