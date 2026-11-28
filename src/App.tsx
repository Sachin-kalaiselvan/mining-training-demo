import { AnimatePresence, motion } from 'framer-motion'
import { Route, Routes, useLocation } from 'react-router-dom'
import { lazy, Suspense } from 'react'
import { Hub } from './pages/Hub'
import { Records } from './pages/Records'
import { MODULES } from './modules'

const Inspection = lazy(() => import('./pages/Inspection'))
const Drill = lazy(() => import('./pages/Drill'))
const Twin = lazy(() => import('./pages/Twin'))
const Explode = lazy(() => import('./pages/Explode'))

export default function App() {
  const loc = useLocation()
  const title = MODULES.find((m) => m.path === loc.pathname)?.title ?? (loc.pathname === '/records' ? 'Training records' : 'Shift-ready training')
  return (
    <>
      <AnimatePresence mode="wait">
        <motion.div key={loc.pathname} className="route" initial={{ opacity: 1 }} exit={{ opacity: 1 }}>
          <Suspense fallback={<Loading />}>
            <Routes location={loc}>
              <Route path="/" element={<Hub />} />
              <Route path="/inspection" element={<Inspection />} />
              <Route path="/drill" element={<Drill />} />
              <Route path="/twin" element={<Twin />} />
              <Route path="/explode" element={<Explode />} />
              <Route path="/records" element={<Records />} />
              <Route path="*" element={<Hub />} />
            </Routes>
          </Suspense>
          <Shutter title={title} />
        </motion.div>
      </AnimatePresence>
    </>
  )
}

// the cage-door wipe between views
function Shutter({ title }: { title: string }) {
  return (
    <motion.div
      className="shutter"
      initial={{ y: '0%' }}
      animate={{ y: '-100%', transition: { duration: 0.75, delay: 0.35, ease: [0.7, 0, 0.2, 1] } }}
      exit={{ y: '0%', transition: { duration: 0.45, ease: [0.7, 0, 0.2, 1] } }}
      style={{ pointerEvents: 'none' }}
    >
      <motion.h2 initial={{ opacity: 0, y: 12 }} animate={{ opacity: [0, 1, 1], y: 0, transition: { duration: 0.5 } }}>
        {title}
      </motion.h2>
      <div className="shutter-edge stripes" />
    </motion.div>
  )
}

function Loading() {
  return (
    <div className="loading">
      <div className="loading-bar stripes" />
      <span>Loading the scene</span>
    </div>
  )
}
