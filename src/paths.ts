/** Builds the app's URLs in one place, so links and route patterns cannot drift apart. */
export const paths = {
  adventures: () => '/',
  catalogue: () => '/catalogue',
  adventure: (adventureId: string) => `/${adventureId}`,
  /** A map as it is used at the table. */
  map: (adventureId: string, mapId: string) => `/${adventureId}/${mapId}`,
  /** The same map with the tools that draw it. */
  mapEdit: (adventureId: string, mapId: string) => `/${adventureId}/${mapId}/edit`,
}
