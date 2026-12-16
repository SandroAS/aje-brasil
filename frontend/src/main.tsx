import '@fontsource-variable/fraunces'
import '@fontsource-variable/inter'
import './index.css'

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, StrictMode, Suspense, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { Toaster } from 'sonner'
import { PublicLayout } from './components/Layout'
import { ApiError } from './lib/api'
import About from './pages/public/About'
import { AcceptInvite, Login } from './pages/public/Auth'
import Home from './pages/public/Home'
import { LibraryDetail, LibraryList } from './pages/public/Library'
import { NewsDetail, NewsList } from './pages/public/News'
import NotFound from './pages/public/NotFound'
import Person from './pages/public/Person'
import { StateDetail, StatesList } from './pages/public/States'
import { Spinner } from './components/ui'

// O painel é carregado sob demanda: visitantes do portal não baixam o código administrativo.
function lazyNamed<M extends Record<string, unknown>>(loader: () => Promise<M>, name: keyof M) {
  const C = lazy(async () => ({ default: (await loader())[name] as ComponentType }))
  return function Lazy() {
    return (
      <Suspense fallback={<Spinner className="py-40" />}>
        <C />
      </Suspense>
    )
  }
}
const AdminLayout = lazyNamed(() => import('./pages/admin/AdminLayout'), 'default')
const Dashboard = lazyNamed(() => import('./pages/admin/Dashboard'), 'default')
const LibraryAdmin = lazyNamed(() => import('./pages/admin/LibraryAdmin'), 'LibraryAdmin')
const LibraryEditor = lazyNamed(() => import('./pages/admin/LibraryAdmin'), 'LibraryEditor')
const Profile = lazyNamed(() => import('./pages/admin/Misc'), 'Profile')
const SiteAdmin = lazyNamed(() => import('./pages/admin/Misc'), 'SiteAdmin')
const StatesAdmin = lazyNamed(() => import('./pages/admin/Misc'), 'StatesAdmin')
const PeopleAdmin = lazyNamed(() => import('./pages/admin/People'), 'PeopleAdmin')
const PersonEditor = lazyNamed(() => import('./pages/admin/People'), 'PersonEditor')
const PostsAdmin = lazyNamed(() => import('./pages/admin/Posts'), 'PostsAdmin')
const PostEditor = lazyNamed(() => import('./pages/admin/Posts'), 'PostEditor')
const UsersAdmin = lazyNamed(() => import('./pages/admin/Users'), 'default')

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
      refetchOnWindowFocus: false,
    },
  },
})

const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/noticias', element: <NewsList /> },
      { path: '/noticias/:slug', element: <NewsDetail /> },
      { path: '/acervo', element: <LibraryList /> },
      { path: '/acervo/:slug', element: <LibraryDetail /> },
      { path: '/estados', element: <StatesList /> },
      { path: '/estados/:uf', element: <StateDetail /> },
      { path: '/pessoas/:slug', element: <Person /> },
      { path: '/sobre', element: <About /> },
      { path: '*', element: <NotFound /> },
    ],
  },
  { path: '/entrar', element: <Login /> },
  { path: '/convite/:token', element: <AcceptInvite /> },
  {
    path: '/painel',
    element: <AdminLayout />,
    children: [
      { index: true, element: <Dashboard /> },
      { path: 'publicacoes', element: <PostsAdmin /> },
      { path: 'publicacoes/nova', element: <PostEditor key="new" /> },
      { path: 'publicacoes/:id', element: <PostEditor /> },
      { path: 'acervo', element: <LibraryAdmin /> },
      { path: 'acervo/novo', element: <LibraryEditor key="new" /> },
      { path: 'acervo/:id', element: <LibraryEditor /> },
      { path: 'pessoas', element: <PeopleAdmin /> },
      { path: 'pessoas/nova', element: <PersonEditor key="new" /> },
      { path: 'pessoas/:id', element: <PersonEditor /> },
      { path: 'estados', element: <StatesAdmin /> },
      { path: 'usuarios', element: <UsersAdmin /> },
      { path: 'institucional', element: <SiteAdmin /> },
      { path: 'perfil', element: <Profile /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toaster position="top-right" richColors closeButton />
    </QueryClientProvider>
  </StrictMode>,
)
