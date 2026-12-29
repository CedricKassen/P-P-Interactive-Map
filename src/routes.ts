import type { RouteObject } from 'react-router'
import { RootLayout } from './layouts/RootLayout'
import { AdventurePage } from './pages/AdventurePage'
import { AdventuresPage } from './pages/AdventuresPage'
import { CataloguePage } from './pages/CataloguePage'
import { MapPage } from './pages/MapPage'
import { NotFoundPage } from './pages/NotFoundPage'

export const routes: RouteObject[] = [
  {
    path: '/',
    Component: RootLayout,
    children: [
      { index: true, Component: AdventuresPage },
      // Static segments win over `:adventureId`, and adventure ids are UUIDs.
      { path: 'catalogue', Component: CataloguePage },
      { path: ':adventureId', Component: AdventurePage },
      { path: ':adventureId/:mapId', Component: MapPage },
      { path: '*', Component: NotFoundPage },
    ],
  },
]
