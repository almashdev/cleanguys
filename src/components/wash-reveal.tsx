"use client"

import Image from "next/image"
import { useCallback, useEffect, useRef, useState } from "react"

// The home hero's before/after: one photo, grimy on the left of the handle and clean on the right. It washes itself
// clean once (the sweep), then the visitor drags the handle or uses the arrow keys. The position lives in a CSS
// variable set straight on the element (no re-render while dragging), only transform and clip-path change, and the box
// has a fixed aspect ratio, so nothing shifts. With reduced motion (system setting or the pause control) there is no
// sweep: it opens at the middle.
const START = 100
const REST = 52
const clamp = (n: number) => Math.min(100, Math.max(0, n))
const paused = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced"

export function WashReveal({ src, alt }: { src: string; alt: string }) {
  const box = useRef<HTMLDivElement>(null)
  const pos = useRef(START)
  const raf = useRef(0)
  const [now, setNow] = useState(REST)

  const set = useCallback((p: number, commit = false) => {
    pos.current = clamp(p)
    box.current?.style.setProperty("--wash", `${pos.current}%`)
    if (commit) setNow(Math.round(pos.current))
  }, [])

  useEffect(() => {
    if (paused()) { set(REST, true); return }
    // the sweep: ease from fully grimy to the rest position
    const t0 = performance.now(), dur = 2300, from = START
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3)
      set(from + (REST - from) * e)
      if (k < 1) raf.current = requestAnimationFrame(step); else setNow(REST)
    }
    const start = setTimeout(() => { raf.current = requestAnimationFrame(step) }, 650)
    return () => { clearTimeout(start); cancelAnimationFrame(raf.current) }
  }, [set])

  const fromPointer = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    cancelAnimationFrame(raf.current)
    set(((e.clientX - r.left) / r.width) * 100)
  }
  const down = useRef(false)

  return (
    <div
      ref={box}
      className="cgh-wash"
      style={{ ["--wash" as string]: `${START}%` }}
      onPointerDown={(e) => { down.current = true; e.currentTarget.setPointerCapture(e.pointerId); fromPointer(e) }}
      onPointerMove={(e) => { if (down.current) fromPointer(e) }}
      onPointerUp={(e) => { down.current = false; e.currentTarget.releasePointerCapture(e.pointerId); setNow(Math.round(pos.current)) }}
      onPointerCancel={() => { down.current = false }}
      data-testid="hero-wash"
    >
      <Image src={src} alt={alt} fill priority sizes="(max-width: 1024px) 92vw, 560px" className="cgh-wash__img cgh-wash__img--dirty" />
      <span className="cgh-wash__grime" aria-hidden="true" />
      <Image src={src} alt="" fill sizes="(max-width: 1024px) 92vw, 560px" className="cgh-wash__img cgh-wash__img--clean" aria-hidden="true" />
      <span className="cgh-wash__tag cgh-wash__tag--before" aria-hidden="true">Before</span>
      <span className="cgh-wash__tag cgh-wash__tag--after" aria-hidden="true">After</span>
      <div
        className="cgh-wash__handle"
        role="slider"
        tabIndex={0}
        aria-label="Wash the driveway: drag to compare before and after"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={100 - now}
        aria-valuetext={`${100 - now} percent clean`}
        onKeyDown={(e) => {
          const d = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -6 : e.key === "ArrowRight" || e.key === "ArrowUp" ? 6 : 0
          if (d) { e.preventDefault(); cancelAnimationFrame(raf.current); set(pos.current + d, true) }
          if (e.key === "Home") { e.preventDefault(); set(100, true) }
          if (e.key === "End") { e.preventDefault(); set(0, true) }
        }}
      >
        <span className="cgh-wash__knob" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" /></svg>
        </span>
      </div>
    </div>
  )
}
