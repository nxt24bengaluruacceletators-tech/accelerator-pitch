import { Link } from 'react-router-dom'

export interface BreadcrumbItem {
  label: string
  to?: string
}

/**
 * Small breadcrumb trail above page titles (e.g. "Dashboard / Pack name").
 * Every segment with a `to` is a real router Link — this used to be plain
 * text, which looked clickable but did nothing.
 */
export function Breadcrumb({ items }: { items: BreadcrumbItem[] }) {
  return (
    <p className="text-xs text-gray-400">
      {items.map((item, i) => (
        <span key={i}>
          {item.to ? (
            <Link to={item.to} className="hover:text-gray-600 hover:underline">
              {item.label}
            </Link>
          ) : (
            item.label
          )}
          {i < items.length - 1 && <span className="px-1">/</span>}
        </span>
      ))}
    </p>
  )
}
