import { StrictMode, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { Navigate, createBrowserRouter, useLocation, type RouteObject } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import Shell from './components/Shell'
import { DHIVEHI, DONATE } from './config'
import { LanguageProvider, withoutLang } from './i18n'
import './index.css'
import './lib/install'
import AboutPage from './pages/AboutPage'
import AtollsPage from './pages/AtollsPage'
import ContactPage from './pages/ContactPage'
import DonatePage from './pages/DonatePage'
import FailedPage from './pages/FailedPage'
import IslandPage from './pages/IslandPage'
import LostPage from './pages/LostPage'
import MapPage from './pages/MapPage'
import MissingPage from './pages/MissingPage'
import SentPage from './pages/SentPage'
import TreePage from './pages/TreePage'
import VolunteerPage from './pages/VolunteerPage'
import WaitingPage from './pages/WaitingPage'

// these bring the lists and form fields with them, which the first page does not need
const AddPage = lazy(() => import('./pages/AddPage'))
const ReviewPages = lazy(() => import('./pages/ReviewPages'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))

const pages = (): RouteObject[] => [
  { index: true, element: <MapPage /> },
  { path: 'register', element: <RegisterPage /> },
  { path: 'lost', element: <LostPage /> },
  { path: 'tree/:id', element: <TreePage /> },
  { path: 'add', element: <AddPage /> },
  { path: 'sent', element: <SentPage /> },
  { path: 'waiting', element: <WaitingPage /> },
  { path: 'about', element: <AboutPage /> },
  { path: 'atolls', element: <AtollsPage /> },
  { path: 'islands', element: <IslandPage /> },
  { path: 'contact', element: <ContactPage /> },
  ...(DONATE ? [{ path: 'donate', element: <DonatePage donate={DONATE} /> }] : []),
  { path: 'moderators', element: <VolunteerPage /> },
  { path: '*', element: <MissingPage /> },
]

/** Dhivehi links that people already have, while Dhivehi is off. Moderators' pages are only in English. */
function InEnglish() {
  const { pathname, search, hash } = useLocation()
  return <Navigate replace to={withoutLang(pathname) + search + hash} />
}

const router = createBrowserRouter(
  [
    {
      element: <Shell />,
      errorElement: <LanguageProvider><FailedPage /></LanguageProvider>,
      children: [
        // inside the frame, so the bar and the other language still work
        DHIVEHI ? { path: '/dv', errorElement: <FailedPage />, children: [{ path: 'review/*', element: <InEnglish /> }, ...pages()] } : { path: '/dv/*', element: <InEnglish /> },
        { path: '/', errorElement: <FailedPage />, children: [{ path: 'review/*', element: <ReviewPages /> }, ...pages()] },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL },
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
