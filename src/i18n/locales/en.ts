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
  },
  map: {
    canvas: 'Map',
    zoom: 'Zoom',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetView: 'Reset view',
    tokenHint: 'Use the arrow keys to move, Page Up and Page Down to change floor.',
    drop: {
      trash: 'Drop here to remove from the map',
      floorUp: '↑ Drop here to move up a floor',
      floorDown: '↓ Drop here to move down a floor',
    },
    floor: {
      label: 'Floor',
      name: 'Floor {{number}}',
      up: 'Show the floor above',
      down: 'Show the floor below',
    },
    edit: {
      toggle: 'Edit map',
      tools: 'Editing tools',
      tool: {
        select: 'Select',
        room: 'Room',
        door: 'Door',
        hallway: 'Hallway',
        stairsUp: 'Stairs up',
        stairsDown: 'Stairs down',
      },
      hint: {
        select: 'Drag a room to move it, or its walls to resize it. Drag the background to pan.',
        room: 'Drag on the grid to draw a room.',
        door: 'Click a wall of a room to put a door in it.',
        hallway: 'Drag from one room to another to join them with a hallway.',
        stairsUp: 'Click in a room to put stairs to the floor above.',
        stairsDown: 'Click in a room to put stairs to the floor below.',
      },
    },
    plan: {
      room: 'Room {{number}}',
      door: 'Door of room {{number}}',
      hallway: 'Hallway from room {{from}} to room {{to}}',
      stairsUp: 'Stairs up from room {{number}}',
      stairsDown: 'Stairs down from room {{number}}',
      roomHint: 'Arrow keys move, Shift and arrow keys resize, Delete removes.',
      itemHint: 'Delete removes.',
    },
    characters: 'Players and enemies',
    dragHint: 'Drag a player or enemy onto the map to place it.',
    remove: 'Remove {{name}} from the map',
    removeShort: 'Remove',
    noCharacters: 'This adventure has no players or enemies to place yet.',
    placedOn: 'Placed on maps',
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
