// Single source of truth for the Headstart logo mark — used in the sidebar
// header, the sign-in page, and (via public/logo-mark.svg) the favicon.
export function LogoMark({ size = 36, className = '' }: { size?: number; className?: string }) {
  return (
    <img
      src="/logo-mark.svg"
      width={size}
      height={size}
      alt="Headstart"
      className={className}
      style={{ width: size, height: size }}
    />
  )
}
