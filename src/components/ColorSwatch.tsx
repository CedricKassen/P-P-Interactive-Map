/** A small dot showing a player's or enemy's colour. */
export function ColorSwatch({ color }: { color: string }) {
  return <span className="color-swatch" style={{ backgroundColor: color }} aria-hidden="true" />
}
