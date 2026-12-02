/**
 * Tells the next page transition which way to slide (Previous / Next). The attribute is read by motion.css and ignored in
 * reduced motion. It clears itself, so unrelated navigation fades and rises instead.
 */
let timer: number | undefined
export function markSlide(direction: 'next' | 'prev'): void {
  const root = document.documentElement
  root.dataset.slide = direction
  window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    delete root.dataset.slide
  }, 800)
}

/** 'next' when `to` is later than `from` (ISO dates and months sort as text), else 'prev'. */
export function slideBetween(from: string, to: string): 'next' | 'prev' {
  return to >= from ? 'next' : 'prev'
}
