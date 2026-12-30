/** Builds the app's URLs in one place, so links and route patterns cannot drift apart. */
export const paths = {
  adventures: () => '/',
  catalogue: () => '/catalogue',
  adventure: (adventureId: string) => `/${adventureId}`,
  /** On a phone, where the maps have the screen to themselves: who and what the adventure has. */
  adventureActors: (adventureId: string) => `/${adventureId}?view=actors`,
  /** A map as it is used at the table. */
  map: (adventureId: string, mapId: string) => `/${adventureId}/${mapId}`,
  /** The same map with the tools that draw it. */
  mapEdit: (adventureId: string, mapId: string) => `/${adventureId}/${mapId}/edit`,
}
