// Consistent, visually richer avatar: a gradient background (deterministic
// per seed, e.g. email or expert id) with the person's initials, instead of
// a flat single-letter circle. Same seed always produces the same gradient,
// so a given user/expert looks the same everywhere it's rendered.
const GRADIENTS: [string, string][] = [
  ['#6366F1', '#3D5AFE'], // brand indigo/blue
  ['#0EA5E9', '#22D3EE'], // sky/cyan
  ['#22C55E', '#84CC16'], // green/lime
  ['#F59E0B', '#EF4444'], // amber/red
  ['#A855F7', '#EC4899'], // purple/pink
  ['#14B8A6', '#3B82F6'], // teal/blue
]

function hashSeed(seed: string): number {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i)
    hash |= 0
  }
  return Math.abs(hash)
}

function initialsFrom(nameOrSeed: string): string {
  const cleaned = nameOrSeed.trim()
  if (!cleaned) return '?'
  // Email-like seeds: use the part before @, split on common separators.
  const base = cleaned.includes('@') ? cleaned.split('@')[0] : cleaned
  const parts = base.split(/[\s._-]+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

const SIZE_CLASSES: Record<string, string> = {
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
}

export function Avatar({
  seed,
  label,
  size = 'md',
  className = '',
  title,
}: {
  /** Stable identity used to pick a deterministic gradient and, if `label` is omitted, the initials. */
  seed: string
  /** Optional display name/label to derive initials from (falls back to `seed`). */
  label?: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
  title?: string
}) {
  const [from, to] = GRADIENTS[hashSeed(seed) % GRADIENTS.length]
  const initials = initialsFrom(label ?? seed)
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${SIZE_CLASSES[size]} ${className}`}
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
      title={title}
    >
      {initials}
    </span>
  )
}
