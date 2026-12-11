import type { ReactNode } from 'react'

/**
 * Sticky action bar for the primary "Back / Continue" (or "Back to
 * dashboard / Start another") buttons on wizard pages. `sticky bottom-0`
 * keeps it pinned to the bottom of the viewport once the page content
 * scrolls past it, instead of the buttons scrolling away with the rest of
 * the page.
 */
export function WizardActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 -mx-4 mt-3 flex flex-wrap justify-end gap-3 border-t border-gray-200 bg-white/95 px-4 py-3 shadow-[0_-2px_8px_-2px_rgba(0,0,0,0.06)] backdrop-blur md:-mx-8 md:px-8">
      {children}
    </div>
  )
}
