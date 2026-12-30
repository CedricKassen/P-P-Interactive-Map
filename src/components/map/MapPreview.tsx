import { useLayoutEffect, useRef } from 'react'
import { drawPreview } from './drawPreview'
import type { FloorPlan } from './plan'

type MapPreviewProps = {
  plan: FloorPlan
  tokens: { x: number; y: number; color: string }[]
  /** What it is painted at; the stylesheet fits it to the card it sits on. */
  width?: number
  height?: number
}

/**
 * A small picture of one floor of a map. Decoration: what it shows is also
 * said in words next to it, so it is hidden from assistive technology.
 */
export function MapPreview({ plan, tokens, width = 320, height = 180 }: MapPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useLayoutEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const density = window.devicePixelRatio || 1
    canvas.width = Math.round(width * density)
    canvas.height = Math.round(height * density)
    ctx.setTransform(density, 0, 0, density, 0, 0)
    const style = getComputedStyle(canvas)
    drawPreview(ctx, {
      width,
      height,
      plan,
      tokens,
      colors: {
        foreground: style.color,
        background: style.backgroundColor,
        focus: style.outlineColor,
      },
    })
  })

  return <canvas ref={canvasRef} className="map-preview" aria-hidden="true" />
}
