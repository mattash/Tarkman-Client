// A wheel, key or touch at a boundary need not scroll. Match the next actual movement
// to recent input, leaving FlashList layout adjustments and live jumps alone.
export function watchReaderScroll(node: HTMLElement, manual: () => void) {
  let pending: { time: number; focus: boolean } | undefined
  const offset = () => Math.max(0, Math.min(node.scrollTop, node.scrollHeight - node.clientHeight))
  // Chrome can apply the movement before dispatching wheel or focusin. Compare
  // with the previous scroll event rather than sampling at input dispatch.
  let lastTop = offset()
  function remember(focus = false) {
    pending = { time: performance.now(), focus }
  }
  function wheel(event: WheelEvent) {
    if (event.deltaY && !event.ctrlKey) remember()
  }
  function touch(event: TouchEvent) {
    if (event.touches.length === 1) remember()
  }
  function key(event: KeyboardEvent) {
    if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) remember()
  }
  function focus() { remember(true) }
  function scroll() {
    const top = offset()
    if (top === lastTop) return
    lastTop = top
    const input = pending
    pending = undefined
    if (!input || performance.now() - input.time > 250) return
    if (input.focus) {
      // Tab can move between visible roles. Only pause when it scrolls the live
      // reading out of view (a recycled row is no longer mounted).
      const live = node.querySelector('[data-current-reading]')?.getBoundingClientRect()
      const frame = node.getBoundingClientRect()
      if (live && live.bottom > frame.top && live.top < frame.bottom) return
    }
    manual()
  }
  node.addEventListener('wheel', wheel, { passive: true })
  node.addEventListener('touchmove', touch, { passive: true })
  node.addEventListener('keydown', key)
  node.addEventListener('focusin', focus)
  node.addEventListener('scroll', scroll)
  return () => {
    node.removeEventListener('wheel', wheel)
    node.removeEventListener('touchmove', touch)
    node.removeEventListener('keydown', key)
    node.removeEventListener('focusin', focus)
    node.removeEventListener('scroll', scroll)
  }
}
