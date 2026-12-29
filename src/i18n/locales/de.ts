import type { Translation } from './en'

export const de: Translation = {
  app: {
    title: 'P&P Interaktive Karte',
    openingDatabase: 'Lokale Datenbank wird geöffnet…',
  },
  nav: {
    label: 'Hauptnavigation',
  },
  language: {
    label: 'Sprache',
  },
  common: {
    delete: '{{name}} löschen',
    breadcrumbs: 'Brotkrumennavigation',
    color: 'Farbe',
  },
  adventures: {
    heading: 'Abenteuer',
    new: 'Neues Abenteuer',
    add: 'Abenteuer hinzufügen',
    empty: 'Noch keine Abenteuer vorhanden.',
  },
  maps: {
    heading: 'Karten',
    new: 'Neue Karte',
    add: 'Karte hinzufügen',
    empty: 'Dieses Abenteuer hat noch keine Karten.',
    placeholder: 'Hier wird die Karte angezeigt.',
  },
  players: {
    heading: 'Spieler',
    new: 'Neuer Spieler',
    add: 'Spieler hinzufügen',
    empty: 'Dieses Abenteuer hat noch keine Spieler.',
  },
  enemies: {
    heading: 'Gegner',
    new: 'Neuer Gegner',
    add: 'Gegner hinzufügen',
    type: 'Typ',
    noTypes: 'Gegner brauchen einen Typ. Lege zuerst einen Gegnertyp im Katalog an.',
    openCatalogue: 'Katalog öffnen',
    empty: 'Dieses Abenteuer hat noch keine Gegner.',
    ungrouped: 'Gegner ohne Gruppe',
    group: 'Gegnergruppe {{number}}',
    newGroup: 'Neue Gruppe',
    newGroupHint: 'Ziehe einen Gegner hierher, um eine neue Gruppe zu beginnen.',
  },
  catalogue: {
    heading: 'Katalog',
    inUse: '„{{name}}“ kann nicht gelöscht werden, da es noch verwendet wird.',
    enemy: {
      heading: 'Gegnertypen',
      new: 'Neuer Gegnertyp',
      add: 'Gegnertyp hinzufügen',
      empty: 'Noch keine Gegnertypen vorhanden.',
    },
    item: {
      heading: 'Gegenstände',
      new: 'Neuer Gegenstand',
      add: 'Gegenstand hinzufügen',
      empty: 'Noch keine Gegenstände vorhanden.',
    },
  },
  notFound: {
    heading: 'Seite nicht gefunden',
    back: 'Zurück zu allen Abenteuern',
  },
  pwa: {
    updateAvailable: 'Eine neue Version ist verfügbar.',
    reload: 'Neu laden',
    offlineReady: 'Bereit für die Offline-Nutzung.',
    dismiss: 'Schließen',
  },
}
