import { useLayoutEffect, useRef } from 'react'
import { drawPreview } from './drawPreview'
import type { FloorPlan } from './plan'

type MapPreviewProps = {
  plan: FloorPlan
  tokens: { x: number; y: number; color: string }[]
}

const WIDTH = 168
const HEIGHT = 112

/**
 * A small picture of one floor of a map. Decoration: what it shows is also
 * said in words next to it, so it is hidden from assistive technology.
 */
export function MapPreview({ plan, tokens }: MapPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useLayoutEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const density = window.devicePixelRatio || 1
    canvas.width = Math.round(WIDTH * density)
    canvas.height = Math.round(HEIGHT * density)
    ctx.setTransform(density, 0, 0, density, 0, 0)
    const style = getComputedStyle(canvas)
    drawPreview(ctx, {
      width: WIDTH,
      height: HEIGHT,
      plan,
      tokens,
      colors: {
        foreground: style.color,
        background: style.backgroundColor,
        focus: style.outlineColor,
      },
    })
  })

  return (
    <canvas
      ref={canvasRef}
      className="map-preview"
      style={{ width: WIDTH, height: HEIGHT }}
      aria-hidden="true"
    />
  )
}
