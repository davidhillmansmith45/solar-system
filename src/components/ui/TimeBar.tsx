import {
  TIME_SCALES,
  useObservatory,
  observatory,
  formatSimDate,
  formatSimDateTime,
} from '../../store/useObservatory'

export function TimeBar() {
  const { paused, timeScale, simTimeMs, live } = useObservatory()
  const scaleLabel = TIME_SCALES.find((t) => t.id === timeScale)?.label ?? ''

  return (
    <div className="glass safe-x rounded-2xl px-2.5 py-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label={paused ? 'Play' : 'Pause'}
          onClick={() => observatory.togglePaused()}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white active:scale-95"
        >
          {paused ? <PlayIcon /> : <PauseIcon />}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2 px-0.5">
            <span className="truncate text-[12px] font-medium tabular-nums text-white/80">
              {live ? formatSimDateTime(simTimeMs) : formatSimDate(simTimeMs)}
            </span>
            <span
              className={`shrink-0 text-[10px] font-semibold uppercase tracking-wider ${
                live ? 'text-accent' : 'text-white/40'
              }`}
            >
              {live ? 'Live · real time' : paused ? 'Paused' : `${scaleLabel} / sec`}
            </span>
          </div>
          <div className="chip-scroll no-scrollbar mt-1.5 gap-1.5">
            <button
              type="button"
              aria-label="Live: show the planets where they are right now"
              aria-pressed={live}
              onClick={() => observatory.goLive()}
              className={`flex min-h-9 items-center gap-1.5 rounded-full border px-3 whitespace-nowrap transition active:scale-95 ${
                live
                  ? 'border-accent/70 bg-accent/15 text-white shadow-[0_0_12px_rgba(255,90,31,0.45)]'
                  : 'border-white/10 bg-white/8 text-white/75'
              }`}
            >
              <span className={live ? 'live-dot' : 'live-dot live-dot-off'} aria-hidden="true" />
              <span className="font-display text-[15px] leading-none tracking-[0.08em]">Live</span>
            </button>
            {TIME_SCALES.map((t) => {
              const active = !live && timeScale === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => observatory.setTimeScale(t.id)}
                  className={`min-h-9 rounded-full px-2.5 text-[11px] font-medium whitespace-nowrap transition active:scale-95 ${
                    active
                      ? 'bg-white text-[#0a0a0e]'
                      : 'bg-white/8 text-white/65'
                  }`}
                >
                  {t.label}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

function PlayIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5.5v13l11-6.5L8 5.5Z" />
    </svg>
  )
}

function PauseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  )
}
