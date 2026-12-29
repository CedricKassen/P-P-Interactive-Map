/** English is the source language: its shape defines the keys every locale must provide. */
export const en = {
  app: {
    title: 'P&P Interactive Map',
    openingDatabase: 'Opening local database…',
  },
  language: {
    label: 'Language',
  },
  common: {
    delete: 'Delete {{name}}',
    breadcrumbs: 'Breadcrumbs',
    color: 'Color',
  },
  adventures: {
    heading: 'Adventures',
    new: 'New adventure',
    add: 'Add adventure',
    empty: 'No adventures yet.',
  },
  maps: {
    heading: 'Maps',
    new: 'New map',
    add: 'Add map',
    empty: 'This adventure has no maps yet.',
    placeholder: 'The map will be shown here.',
  },
  players: {
    heading: 'Players',
    new: 'New player',
    add: 'Add player',
    empty: 'This adventure has no players yet.',
  },
  enemies: {
    heading: 'Enemies',
    new: 'New enemy',
    add: 'Add enemy',
    empty: 'This adventure has no enemies yet.',
    ungrouped: 'Ungrouped enemies',
    group: 'Enemy group {{number}}',
    newGroup: 'New group',
    newGroupHint: 'Drag an enemy here to start a new group.',
  },
  notFound: {
    heading: 'Page not found',
    back: 'Back to all adventures',
  },
  pwa: {
    updateAvailable: 'A new version is available.',
    reload: 'Reload',
    offlineReady: 'Ready to work offline.',
    dismiss: 'Dismiss',
  },
}

type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> }

export type Translation = Shape<typeof en>
