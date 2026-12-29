import { MapWorkspace } from '../components/map/MapWorkspace'

/** `/:adventureId/:mapId/edit` — the same map with the tools that draw its floor plan. */
export function MapEditPage() {
  return <MapWorkspace mode="edit" />
}
