import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from 'zustand'
import { useSceneReady, xrStore } from '../three/Stage'
import type { ModuleInfo } from '../modules'

export function useClock(running: boolean) {
  const [secs, setSecs] = useState(0)
  const start = useRef<number | null>(null)
  useEffect(() => {
    if (!running) return
    start.current = performance.now() - secs * 1000
    const id = setInterval(() => setSecs((performance.now() - start.current!) / 1000), 250)
    return () => clearInterval(id)
  }, [running])
  return [secs, () => setSecs(0)] as const
}

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export function TopBar({ mod, secs, right }: { mod: ModuleInfo; secs?: number; right?: ReactNode }) {
  return (
    <header className="topbar">
      <Link to="/" className="topbar-back" aria-label="Back to all modules">
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M11 3 5 9l6 6" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
        <span>Modules</span>
      </Link>
      <div className="topbar-title">
        <span className="topbar-phase">{mod.phase}</span>
        <h1>{mod.title}</h1>
      </div>
      <div className="topbar-right">
        {secs !== undefined && <span className="topbar-clock" aria-label="Time on task">{fmtTime(secs)}</span>}
        {right}
        {mod.vr && <VRButton />}
      </div>
    </header>
  )
}

export function VRButton() {
  const [supported, setSupported] = useState<boolean | null>(null)
  const session = useStore(xrStore, (s) => s.session)
  useEffect(() => {
    const xr = (navigator as Navigator & { xr?: { isSessionSupported: (m: string) => Promise<boolean> } }).xr
    if (!xr) return setSupported(false)
    xr.isSessionSupported('immersive-vr').then(setSupported).catch(() => setSupported(false))
  }, [])
  if (session) return null
  return (
    <button
      className="btn btn-ghost vr-btn"
      onClick={() => supported && xrStore.enterVR()}
      title={supported ? 'Open in your headset' : 'Open this page in the Meta Quest browser to use VR'}
      aria-disabled={!supported}
    >
      <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden><path d="M2 2h16v8h-5l-3-3-3 3H2z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>
      {supported ? 'Enter VR' : 'VR on Quest'}
    </button>
  )
}

export function Panel({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <motion.aside
      className={`panel${wide ? ' panel-wide' : ''}`}
      initial={{ x: 40, opacity: 0 }}
      animate={{ x: 0, opacity: 1, transition: { delay: 0.9, duration: 0.6, ease: [0.2, 0.7, 0.1, 1] } }}
    >
      {children}
    </motion.aside>
  )
}

// swaps panel content with a short slide so the trainee sees the step change
export function Step({ k, children }: { k: string; children: ReactNode }) {
  return (
    <motion.div key={k} className="step" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.32, ease: [0.2, 0.7, 0.1, 1] }}>
      {children}
    </motion.div>
  )
}

export function ScoreDial({ score, pass, passed }: { score: number; pass: number; passed?: boolean }) {
  const r = 52
  const c = 2 * Math.PI * r
  // a high score can still fail, e.g. a missed critical defect
  const ok = passed ?? score >= pass
  return (
    <div className="dial">
      <svg width="132" height="132" viewBox="0 0 132 132">
        <circle cx="66" cy="66" r={r} fill="none" stroke="var(--line)" strokeWidth="10" />
        <motion.circle
          cx="66" cy="66" r={r} fill="none" stroke={ok ? 'var(--go)' : 'var(--stop)'} strokeWidth="10" strokeLinecap="butt"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - score / 100) }}
          transition={{ duration: 1.1, ease: [0.2, 0.7, 0.1, 1] }} transform="rotate(-90 66 66)"
        />
        {/* pass mark tick */}
        <line x1="66" y1="8" x2="66" y2="20" stroke="var(--ink)" strokeWidth="2" transform={`rotate(${pass * 3.6} 66 66)`} />
      </svg>
      <div className="dial-num">
        <CountUp to={score} />
        <span>{ok ? 'Pass' : 'Not yet'}</span>
      </div>
    </div>
  )
}

function CountUp({ to }: { to: number }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    let raf = 0
    const t0 = performance.now()
    const tick = () => {
      const p = Math.min(1, (performance.now() - t0) / 1000)
      setV(Math.round(to * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return <strong>{v}</strong>
}

export function Hint({ children }: { children: ReactNode }) {
  return <p className="hint">{children}</p>
}

// overlay on the viewport while the scene streams in
export function SceneLoading() {
  const ready = useSceneReady((s) => s.ready)
  return (
    <AnimatePresence>
      {!ready && (
        <motion.div className="scene-loading" initial={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.6 } }}>
          <div className="loading-bar stripes" />
          <span>Loading the scene</span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

// start buttons wait for the scene so nothing starts against a black screen
export function StartButton({ onClick, children, className = 'btn btn-primary' }: { onClick: () => void; children: ReactNode; className?: string }) {
  const ready = useSceneReady((s) => s.ready)
  return (
    <button className={className} disabled={!ready} onClick={onClick}>
      {ready ? children : 'Loading the scene'}
    </button>
  )
}
