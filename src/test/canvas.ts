/**
 * jsdom does not paint. This stands in for the 2D context and records what is
 * drawn, so tests can assert on the last painted frame.
 */

export type DrawCall = { method: string; args: unknown[] }

const frames = new WeakMap<HTMLCanvasElement, DrawCall[]>()
const contexts = new WeakMap<HTMLCanvasElement, unknown>()

function createContext(canvas: HTMLCanvasElement) {
  frames.set(canvas, [])
  return new Proxy<Record<string | symbol, unknown>>(
    {},
    {
      // Any property that was not assigned (fillStyle, font, …) is a drawing method.
      get(properties, name) {
        if (name in properties) return properties[name]
        // Text is as wide as it is long: seven pixels a character.
        if (name === 'measureText') return (text: string) => ({ width: text.length * 7 })
        return (...args: unknown[]) => {
          // Every frame starts by clearing the canvas.
          if (name === 'clearRect') frames.set(canvas, [])
          frames.get(canvas)!.push({ method: String(name), args })
        }
      },
    },
  )
}

export function installCanvasMock(): void {
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    if (!contexts.has(this)) contexts.set(this, createContext(this))
    return contexts.get(this)
  } as typeof HTMLCanvasElement.prototype.getContext

  // jsdom has no layout and therefore no ResizeObserver either.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

/** The drawing calls of the frame painted last. */
export function lastFrame(canvas: HTMLElement): DrawCall[] {
  return frames.get(canvas as HTMLCanvasElement) ?? []
}
