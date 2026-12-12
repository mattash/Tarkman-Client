import { expect, it, jest } from '@jest/globals'
import { watchReaderScroll } from '../features/live/webReaderScroll'

const { JSDOM } = jest.requireActual('jsdom') as { JSDOM: new (html: string) => { window: Window & typeof globalThis } }

function reader() {
  const { window } = new JSDOM('<div><section data-current-reading></section></div>')
  const node = window.document.querySelector('div')!
  Object.defineProperties(node, { scrollHeight: { value: 800 }, clientHeight: { value: 300 } })
  const manual = jest.fn()
  const stop = watchReaderScroll(node, manual)
  const scroll = (top: number) => {
    node.scrollTop = top
    node.dispatchEvent(new window.Event('scroll'))
  }
  const wheel = (deltaY: number) => node.dispatchEvent(new window.WheelEvent('wheel', { deltaY }))
  return { node, window, scroll, wheel, manual, stop }
}

it('ignores boundary gestures, overscroll and unprompted jumps, but detects a real wheel scroll', () => {
  const { node, window, scroll, wheel, manual, stop } = reader()
  wheel(-120)
  scroll(-10)
  scroll(0)
  expect(manual).not.toHaveBeenCalled()
  // Rebinding before a programmatic live jump discards the previous input.
  stop()
  const cleanup = watchReaderScroll(node, manual)
  scroll(500)
  wheel(120)
  scroll(521)
  scroll(500)
  expect(manual).not.toHaveBeenCalled()
  node.scrollTop = 300 // Chrome may update the position before the wheel event.
  wheel(-200)
  scroll(300)
  expect(manual).toHaveBeenCalledTimes(1)
  cleanup()
  wheel(-120)
  scroll(180)
  expect(manual).toHaveBeenCalledTimes(1)
  window.close()
})

it('pauses when focus scrolls the live reading out of view, not between visible roles', () => {
  const { node, window, scroll, manual, stop } = reader()
  const live = node.querySelector('section')!
  node.getBoundingClientRect = () => new window.DOMRect(0, 50, 320, 300)
  live.getBoundingClientRect = () => new window.DOMRect(0, 50 - node.scrollTop, 320, 200)
  const focus = () => node.dispatchEvent(new window.FocusEvent('focusin'))
  focus()
  scroll(80)
  expect(manual).not.toHaveBeenCalled()
  node.scrollTop = 250
  focus()
  scroll(250)
  expect(manual).toHaveBeenCalledTimes(1)
  stop()
  window.close()
})

it('requires actual scrolling for page keys and single-finger gestures', () => {
  const { node, window, scroll, manual, stop } = reader()
  node.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Home' }))
  scroll(0)
  expect(manual).not.toHaveBeenCalled()
  node.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'PageDown' }))
  scroll(300)
  expect(manual).toHaveBeenCalledTimes(1)
  node.dispatchEvent(Object.assign(new window.Event('touchmove'), { touches: [{}] }))
  scroll(280)
  expect(manual).toHaveBeenCalledTimes(2)
  stop()
  window.close()
})
