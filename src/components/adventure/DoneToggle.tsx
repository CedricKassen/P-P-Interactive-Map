type DoneToggleProps = {
  /** Shown beside the box: "Slain", "Picked up". */
  label: string
  /** The same with the name of what it is about, for a screen reader. */
  fullLabel: string
  checked: boolean
  onChange: (checked: boolean) => unknown
}

/** A tick in the row of an enemy or an item for what the players have done with it. */
export function DoneToggle({ label, fullLabel, checked, onChange }: DoneToggleProps) {
  return (
    <label className="done-toggle">
      <input
        type="checkbox"
        aria-label={fullLabel}
        checked={checked}
        onChange={(event) => void onChange(event.target.checked)}
      />
      <span>{label}</span>
    </label>
  )
}
