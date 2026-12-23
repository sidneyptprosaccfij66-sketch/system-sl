'use client'
import React, {
  Children,
  cloneElement,
  isValidElement,
  useLayoutEffect,
  useRef,
} from 'react'
import { createGlass, follow } from './glass.mjs'
import './GlassSwitch.css'

// Keep the real buttons as the only controls. Dragging previews a destination
// without activating it until release (especially important for camera actions).
export default function GlassSwitch({
  as: Tag = 'div',
  className = '',
  children,
  ...props
}) {
  const root = useRef(null),
    view = useRef(null),
    pill = useRef(null),
    glass = useRef(null),
    gesture = useRef(null),
    // A released button waits here until React shows it as chosen.
    chosen = useRef(null),
    suppress = useRef(false)
  const buttons = () =>
    Array.from(root.current.querySelectorAll(':scope > button'))
  const active = () =>
    buttons().find((b) =>
      b.matches('.active'),
    )
  const boxOf = (b) =>
    b
      ? { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight }
      : null
  function sync(instant = false) {
    const current = active()
    for (const b of buttons()) {
      if (Tag === 'nav') {
        if (b === current) b.setAttribute('aria-current', 'page')
        else b.removeAttribute('aria-current')
      } else if (!b.hasAttribute('role'))
        // Tabs and radio buttons say it with aria-selected and aria-checked.
        b.setAttribute('aria-pressed', String(b === current))
    }
    if (gesture.current) return
    if (chosen.current) {
      if (chosen.current.b !== current) return
      clearTimeout(chosen.current.timer)
      chosen.current = null
    }
    glass.current?.aim(boxOf(current), { instant })
  }
  useLayoutEffect(() => {
    const own = createGlass({
      root: root.current,
      view: view.current,
      pill: pill.current,
      items: () =>
        Array.from(root.current.querySelectorAll(':scope > button > .glassItem')),
    })
    glass.current = own
    sync(true)
    // A new size moves the buttons, so the pill jumps along with them.
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver(() => own.measure() && sync(true))
        : null
    observer?.observe(root.current)
    // Labels change their width when the font arrives.
    document.fonts?.ready.then(() => {
      if (glass.current === own && !gesture.current) sync(true)
    })
    return () => {
      observer?.disconnect()
      clearTimeout(chosen.current?.timer)
      own.destroy()
      glass.current = null
    }
    // The glass lives as long as the element, `sync` below follows the choice.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useLayoutEffect(() => {
    sync()
    glass.current?.refresh()
  })
  function preview(b) {
    const old = root.current.querySelector('[data-preview]')
    if (old === b) return
    old?.removeAttribute('data-preview')
    b?.setAttribute('data-preview', '')
  }
  function down(e) {
    if (!e.isPrimary || e.button !== 0 || gesture.current) return
    suppress.current = false
    const b = e.target.closest('button')
    if (!b || b.disabled || !glass.current) return
    const [x, y] = glass.current.local(e),
      box = boxOf(b)
    clearTimeout(chosen.current?.timer)
    chosen.current = null
    gesture.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      // The lens keeps its place under the finger while it is dragged.
      dx: box.x + box.w / 2 - x,
      dy: box.y + box.h / 2 - y,
      since: e.timeStamp,
      b,
      drag: false,
    }
    root.current.setAttribute('data-held', '')
    preview(b)
    glass.current.aim(box, { held: true })
  }
  function move(e) {
    const g = gesture.current
    if (!g || g.id !== e.pointerId || !glass.current) return
    if (!g.drag) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 4) return
      g.drag = true
      // A finger is captured by the button it touched. After this line that
      // button reports a lost capture, which is not the end of the gesture.
      root.current.setPointerCapture?.(g.id)
    }
    const options = buttons().filter((b) => !b.disabled)
    if (!options.length) return cancel(e)
    const [x, y] = glass.current.local(e)
    const { index, box } = follow(options.map(boxOf), x + g.dx, y + g.dy)
    g.b = options[index]
    preview(g.b)
    glass.current.aim(box, { held: true })
  }
  function finish() {
    gesture.current = null
    root.current.removeAttribute('data-held')
    preview(null)
  }
  function cancel(e) {
    if (gesture.current?.id !== e.pointerId) return
    finish()
    sync()
  }
  function release(e) {
    const g = gesture.current
    if (g?.id !== e.pointerId) return
    const rect = root.current.getBoundingClientRect()
    if (e.clientY < rect.top - 90 || e.clientY > rect.bottom + 90) {
      suppress.current = true
      return cancel(e)
    }
    finish()
    // The lens lands on the released button. If the press chose nothing, for
    // example in a camera dialog, it returns to the current one.
    chosen.current = {
      b: g.b,
      timer: setTimeout(() => {
        chosen.current = null
        if (root.current) sync()
      }, 350),
    }
    glass.current?.aim(boxOf(g.b))
    // A drag gives no click of its own, and neither does a long press on iOS.
    if (g.drag || e.timeStamp - g.since > 350) {
      if (g.b !== active()) g.b.click()
      suppress.current = true
    }
  }
  return (
    <Tag
      {...props}
      ref={root}
      className={'glassSwitch ' + className}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={cancel}
      onLostPointerCapture={(e) => {
        if (e.target === root.current) cancel(e)
      }}
      onPointerLeave={(e) => {
        if (!gesture.current?.drag) cancel(e)
      }}
      onContextMenu={(e) => {
        if (gesture.current) e.preventDefault()
      }}
      onClickCapture={(e) => {
        if (suppress.current && e.detail) {
          e.preventDefault()
          e.stopPropagation()
          suppress.current = false
        }
      }}
      onKeyDown={(e) => {
        if (
          !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) ||
          e.altKey ||
          e.ctrlKey ||
          e.metaKey
        )
          return
        const list = buttons().filter((b) => !b.disabled),
          i = list.indexOf(e.target)
        if (i < 0) return
        e.preventDefault()
        list[
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? list.length - 1
              : (i + (e.key === 'ArrowRight' ? 1 : -1) + list.length) %
                list.length
        ].focus()
      }}
    >
      <span className="glassPill" aria-hidden="true" ref={pill} />
      {/* The lens cuts a hole in a label. The button itself stays whole, or
          the browser would not find it under the finger. */}
      {Children.map(children, (child) =>
        isValidElement(child) && child.type === 'button'
          ? cloneElement(
              child,
              undefined,
              <span className="glassItem">{child.props.children}</span>,
            )
          : child,
      )}
      <canvas className="glassView" aria-hidden="true" ref={view} />
    </Tag>
  )
}
