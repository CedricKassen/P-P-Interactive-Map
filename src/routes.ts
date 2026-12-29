import type { RouteObject } from 'react-router'
import { RootLayout } from './layouts/RootLayout'
import { AdventurePage } from './pages/AdventurePage'
import { AdventuresPage } from './pages/AdventuresPage'
import { MapPage } from './pages/MapPage'
import { NotFoundPage } from './pages/NotFoundPage'

export const routes: RouteObject[] = [
  {
    path: '/',
    Component: RootLayout,
    children: [
      { index: true, Component: AdventuresPage },
      { path: ':adventureId', Component: AdventurePage },
      { path: ':adventureId/:mapId', Component: MapPage },
      { path: '*', Component: NotFoundPage },
    ],
  },
]
