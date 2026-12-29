import type { RouteObject } from 'react-router'
import { PageLayout } from './layouts/PageLayout'
import { RootLayout } from './layouts/RootLayout'
import { AdventurePage } from './pages/AdventurePage'
import { AdventuresPage } from './pages/AdventuresPage'
import { CataloguePage } from './pages/CataloguePage'
import { MapEditPage } from './pages/MapEditPage'
import { MapPage } from './pages/MapPage'
import { NotFoundPage } from './pages/NotFoundPage'

export const routes: RouteObject[] = [
  {
    path: '/',
    Component: RootLayout,
    children: [
      {
        // Pages that are read and filled in: a header, and a column of content.
        Component: PageLayout,
        children: [
          { index: true, Component: AdventuresPage },
          // Static segments win over `:adventureId`, and adventure ids are UUIDs.
          { path: 'catalogue', Component: CataloguePage },
          { path: ':adventureId', Component: AdventurePage },
          { path: '*', Component: NotFoundPage },
        ],
      },
      // The map takes the whole window, with a bar of its own.
      { path: ':adventureId/:mapId', Component: MapPage },
      { path: ':adventureId/:mapId/edit', Component: MapEditPage },
    ],
  },
]
