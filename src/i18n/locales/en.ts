/** English is the source language: its shape defines the keys every locale must provide. */
export const en = {
  app: {
    title: 'P&P Interactive Map',
    openingDatabase: 'Opening local database…',
  },
  nav: {
    label: 'Main',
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
    type: 'Type',
    noTypes: 'Enemies need a type. Add an enemy type to the catalogue first.',
    openCatalogue: 'Open catalogue',
    empty: 'This adventure has no enemies yet.',
    ungrouped: 'Ungrouped enemies',
    group: 'Enemy group {{number}}',
    newGroup: 'New group',
    newGroupHint: 'Drag an enemy here to start a new group.',
  },
  catalogue: {
    heading: 'Catalogue',
    inUse: '“{{name}}” cannot be deleted because it is still in use.',
    enemy: {
      heading: 'Enemy types',
      new: 'New enemy type',
      add: 'Add enemy type',
      empty: 'No enemy types yet.',
    },
    item: {
      heading: 'Items',
      new: 'New item',
      add: 'Add item',
      empty: 'No items yet.',
    },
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
