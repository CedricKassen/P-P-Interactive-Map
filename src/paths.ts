/** Builds the app's URLs in one place, so links and route patterns cannot drift apart. */
export const paths = {
  adventures: () => '/',
  adventure: (adventureId: string) => `/${adventureId}`,
  map: (adventureId: string, mapId: string) => `/${adventureId}/${mapId}`,
}
