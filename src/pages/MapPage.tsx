import { MapWorkspace } from '../components/map/MapWorkspace'

/** `/:adventureId/:mapId` — a map as it is used at the table: its tokens and floors, no tools. */
export function MapPage() {
  return <MapWorkspace mode="run" />
}
