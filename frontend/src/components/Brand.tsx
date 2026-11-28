export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <div className="grid flex-none place-items-center rounded-[6px] bg-fg" style={{ width: size, height: size }}>
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none" stroke="#0A0B0D" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M2 12h5l2.5-6 5 12 2.5-6h5" />
      </svg>
    </div>
  )
}
