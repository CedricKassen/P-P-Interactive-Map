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
        // The pages above an adventure: a bar that leads to each of them, and the page below it.
        Component: PageLayout,
        children: [
          { index: true, Component: AdventuresPage },
          // Static segments win over `:adventureId`, and adventure ids are UUIDs.
          { path: 'catalogue', Component: CataloguePage },
          { path: '*', Component: NotFoundPage },
        ],
      },
      // An adventure and its maps take the whole window, each with a bar of its own.
      { path: ':adventureId', Component: AdventurePage },
      { path: ':adventureId/:mapId', Component: MapPage },
      { path: ':adventureId/:mapId/edit', Component: MapEditPage },
    ],
  },
]
