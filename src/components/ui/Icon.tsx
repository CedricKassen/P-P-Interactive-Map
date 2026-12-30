/** The line drawings used on buttons, as SVG path data on a 20 × 20 grid. */
const PATHS = {
  back: 'M12 4l-6 6 6 6',
  chevronDown: 'M5 8l5 5 5-5',
  chevronUp: 'M5 12l5-5 5 5',
  close: 'M5 5l10 10M15 5L5 15',
  more: 'M4.5 10h.01M10 10h.01M15.5 10h.01',
  grip: 'M7.5 5h.01M12.5 5h.01M7.5 10h.01M12.5 10h.01M7.5 15h.01M12.5 15h.01',
  group: 'M3 6h5l2 2h7v8H3z',
  check: 'M4 10.5l4 4 8-9',
  undo: 'M4 8h8a4 4 0 010 8H8M4 8l4-4M4 8l4 4',
  redo: 'M16 8H8a4 4 0 000 8h4M16 8l-4-4M16 8l-4 4',
  plus: 'M10 4v12M4 10h12',
  minus: 'M4 10h12',
  fit: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4',
  up: 'M10 16V4M5 9l5-5 5 5',
  down: 'M10 4v12M5 11l5 5 5-5',
  remove: 'M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10',
  tokens: 'M7 9a3 3 0 100-6 3 3 0 000 6zM2 17a5 5 0 0110 0M14 4l3.5 3.5L14 11l-3.5-3.5z',
  edit: 'M4 16l1-4 8-8 3 3-8 8zM11 6l3 3',
  play: 'M6 4l10 6-10 6z',
  select: 'M5 3l10 7-4.5 1L8 16z',
  room: 'M4 5h12v10H4z',
  door: 'M3 10h4M13 10h4M7 7h6v6H7z',
  hallway: 'M3 7h14M3 13h14',
  stairsUp: 'M3 16h4v-4h4V8h4V4M15 4l-3 1M15 4l1 3',
  stairsDown: 'M3 4h4v4h4v4h4v4M15 16l-3-1M15 16l1-3',
  note: 'M4 4h12v8l-4 4H4zM16 12h-4v4M7 8h6M7 11h3',
  actor: 'M7 9a3 3 0 100-6 3 3 0 000 6zM2 17a5 5 0 0110 0M14 4l3.5 3.5L14 11l-3.5-3.5z',
  devices: 'M2 5h11v7H2zM5 15h5M15 8h3v8h-3z',
} as const

export type IconName = keyof typeof PATHS

/** Decoration only: whatever it sits on names itself in text or with `aria-label`. */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      aria-hidden="true"
      viewBox="0 0 20 20"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'more' || name === 'grip' ? 2.6 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
