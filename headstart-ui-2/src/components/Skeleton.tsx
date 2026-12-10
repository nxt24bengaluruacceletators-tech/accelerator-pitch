/**
 * Lightweight shimmer/pulse skeleton placeholders used while real content is
 * still loading (pack list, library/activity entries, wizard pages hydrating
 * from DynamoDB, the Details panel). Pure Tailwind `animate-pulse` blocks —
 * no extra dependency.
 */
export function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-gray-200/80 ${className}`} />
}

export function SkeletonText({ width = 'w-full', className = '' }: { width?: string; className?: string }) {
  return <SkeletonBlock className={`h-3.5 ${width} ${className}`} />
}

export function SkeletonCircle({ size = 'h-10 w-10' }: { size?: string }) {
  return <SkeletonBlock className={`${size} rounded-full`} />
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-gray-100 sm:p-5">
      <div className="flex items-center gap-3">
        <SkeletonCircle />
        <div className="flex-1 space-y-2">
          <SkeletonText width="w-1/3" />
          <SkeletonText width="w-1/4" />
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {Array.from({ length: lines }).map((_, i) => (
          <SkeletonText key={i} width={i === lines - 1 ? 'w-2/3' : 'w-full'} />
        ))}
      </div>
    </div>
  )
}

/** Mimics the Dashboard's desktop table rows while packs are still loading. */
export function SkeletonTableRows({ rows = 5 }: { rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <tr key={i} className="border-b border-gray-50 last:border-0">
          <td className="px-5 py-4">
            <SkeletonText width="w-40" className="mb-2" />
            <SkeletonText width="w-24" />
          </td>
          <td className="px-5 py-4">
            <SkeletonBlock className="h-5 w-20 rounded-full" />
          </td>
          <td className="px-5 py-4">
            <SkeletonText width="w-28" />
          </td>
          <td className="px-5 py-4">
            <SkeletonText width="w-16" />
          </td>
          <td className="px-5 py-4">
            <SkeletonText width="w-32" />
          </td>
        </tr>
      ))}
    </>
  )
}

/** List-row skeleton for Library / Activity Log. */
export function SkeletonListRows({ rows = 4 }: { rows?: number }) {
  return (
    <ul className="divide-y divide-gray-50">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="flex items-center justify-between gap-2 py-3">
          <SkeletonText width="w-48" />
          <SkeletonText width="w-28" />
        </li>
      ))}
    </ul>
  )
}

/** Full wizard-page skeleton shown while `usePackWizard().loading` is true
 * — i.e. hydrating a pack from DynamoDB (hard reload / direct URL nav) —
 * so the page doesn't flash a "No analysis yet" fallback before data
 * actually arrives. */
export function WizardSkeleton() {
  return (
    <div>
      <SkeletonText width="w-40" className="mb-3" />
      <SkeletonBlock className="h-8 w-64" />
      <SkeletonText width="w-80" className="mt-2" />
      <SkeletonBlock className="mt-6 h-14 w-full rounded-xl" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </div>
  )
}
