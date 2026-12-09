// App.jsx
// Las dos caras del sistema: la pagina de turnos (/) y el panel (/admin).

import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import Reservar from './Reservar.jsx'

// lazy() hace que el codigo del panel se descargue recien cuando alguien entra
// a /admin. Quien solo saca un turno no lo baja.
const Admin = lazy(() => import('./Admin.jsx'))

// En GitHub Pages el sitio vive en una subcarpeta (/lodepanky/); en Vercel, en la raiz.
const CARPETA = import.meta.env.BASE_URL.replace(/\/$/, '')

export default function App() {
  return (
    <BrowserRouter basename={CARPETA || undefined}>
      <Routes>
        <Route path="/" element={<Reservar />} />
        <Route
          path="/admin"
          element={
            <Suspense fallback={<p className="p-6 text-center text-sm text-carbon-400">Cargando...</p>}>
              <Admin />
            </Suspense>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
