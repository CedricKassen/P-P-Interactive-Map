import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

type MenuProps = {
  /** Names the button for assistive technology; shown as its tooltip. */
  label: string
  /** What the button shows. */
  button: ReactNode
  /** The items: buttons or links with `role="menuitem"` (or `menuitemcheckbox`). */
  children: ReactNode
  className?: string
}

/**
 * A button that opens a short list of actions below it. Choosing an item
 * closes the list, as do Escape and a press anywhere else; the arrow keys move
 * between the items.
 */
export function Menu({ label, button, children, className }: MenuProps) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const id = useId()

  const items = () =>
    [...(root.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? [])].filter(
      (item) => !item.hasAttribute('disabled'),
    )

  useEffect(() => {
    if (!open) return
    // A list that opens past the edge of the window is brought into it.
    root.current?.querySelector('[role="menu"]')?.scrollIntoView?.({ block: 'nearest' })
    items()[0]?.focus({ preventScroll: true })
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  function handleKeyDown(event: KeyboardEvent) {
    if (!open) return
    if (event.key === 'Escape') {
      event.stopPropagation()
      setOpen(false)
      root.current?.querySelector('button')?.focus()
      return
    }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const all = items()
    const index = all.indexOf(document.activeElement as HTMLElement)
    all[(index + step + all.length) % all.length]?.focus()
  }

  return (
    <div ref={root} className={`menu ${className ?? ''}`} onKeyDown={handleKeyDown}>
      <button
        type="button"
        className="icon-button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
      >
        {button}
      </button>
      {open && (
        // Choosing anything in the list closes it.
        <div id={id} role="menu" aria-label={label} onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  )
}
