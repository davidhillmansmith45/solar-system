import { useEffect } from 'react'

/**
 * Hides in-scene planet labels (drei <Html>) that overlap a translucent UI panel.
 * The labels already sit below the UI in stacking order (zIndexRange [10, 0] vs z-30+),
 * but the glass panels are see-through, so a label behind them still shows through.
 * Runs every animation frame; only touches the style when the hidden state changes.
 */
export function LabelOcclusion() {
  useEffect(() => {
    let raf = 0
    const tick = () => {
      const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-ui-panel]'))
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
      const labels = document.querySelectorAll<HTMLElement>('[data-scene-label]')
      labels.forEach((label) => {
        const r = label.getBoundingClientRect()
        const hidden =
          r.width > 0 &&
          panels.some((p) => r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top)
        const next = hidden ? 'hidden' : ''
        if (label.style.visibility !== next) label.style.visibility = next
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])
  return null
}
