import type { ReactNode } from 'react'

type LaneHeaderProps = {
  /** The id of the heading, which names the lane. */
  id: string
  title: string
  /** How many there are of what the lane lists. */
  count: number
  /** Goes at the far end: what adds to the lane, where there is room for it up here. */
  children?: ReactNode
}

/** The top of a lane of the adventure screen: what it lists, and how many of it. */
export function LaneHeader({ id, title, count, children }: LaneHeaderProps) {
  return (
    <header className="lane-header">
      <h2 id={id}>{title}</h2>
      {count > 0 && <span className="lane-count">{count}</span>}
      {children}
    </header>
  )
}
