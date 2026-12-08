/**
 * Monogram on a notebook cover: ballpoint-blue square with a red margin
 * stripe down its left edge, the same device used across the app.
 */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <div
      aria-hidden="true"
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-[7px] bg-accent font-display font-bold tracking-tight text-accent-ink"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      <span
        className="absolute inset-y-0 bg-margin"
        style={{ left: Math.round(size * 0.18), width: Math.max(1, Math.round(size / 28)) }}
      />
      <span className="relative pl-[18%]">FG</span>
    </div>
  )
}

export function BrandBlock() {
  return (
    <div className="flex items-center gap-3">
      <BrandMark size={34} />
      <div className="min-w-0 leading-tight">
        <p className="font-display text-[15px] font-semibold tracking-tight text-ink">
          Fahad&apos;s second brain
        </p>
        <p className="text-[12px] text-muted">Ask Fahad Gul anything</p>
      </div>
    </div>
  )
}
