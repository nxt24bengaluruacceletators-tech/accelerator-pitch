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
    <div className="sticky bottom-0 -mx-4 mt-6 flex flex-wrap justify-end gap-3 border-t border-gray-100 bg-white/95 px-4 py-4 backdrop-blur sm:-mx-0 sm:rounded-t-xl sm:px-5">
      {children}
    </div>
  )
}
