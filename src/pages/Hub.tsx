import * as THREE from 'three'
import { motion } from 'framer-motion'
import { useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useFrame } from '@react-three/fiber'
import { Stage } from '../three/Stage'
import { PitSite } from '../three/Site'
import { HaulTruck } from '../three/HaulTruck'
import { MODULES } from '../modules'
import { bestFor, useProgress } from '../store/progress'
import './hub.css'

export function Hub() {
  const nav = useNavigate()
  const { trainee, setTrainee, attempts } = useProgress()
  const passedCount = MODULES.filter((m) => bestFor(attempts, m.id)?.passed).length
  return (
    <div className="hub">
      <div className="hub-scene">
        <Stage camera={{ position: [40, 14, 30], fov: 34 }} bloom={0.45}>
          <PitSite />
          <group position={[-2, 0, 0]}>
            <HaulTruck />
          </group>
          <HeroCamera />
        </Stage>
      </div>
      <div className="hub-shade" />

      <motion.section className="hub-copy" initial="hide" animate="show" variants={{ show: { transition: { staggerChildren: 0.08, delayChildren: 1.0 } } }}>
        <motion.h1 variants={rise}>Shift&#8209;ready</motion.h1>
        <motion.p className="hub-lede" variants={rise}>
          Interactive safety and equipment training for mine crews. Runs in the browser, and in a Meta Quest headset for the walk-round and the gas drill.
        </motion.p>

        <motion.label className="hub-name" variants={rise}>
          <span>Trainee</span>
          <input value={trainee} onChange={(e) => setTrainee(e.target.value)} placeholder="Your name for the record" maxLength={40} />
        </motion.label>

        <motion.ol className="shift" variants={rise}>
          {MODULES.map((m, i) => {
            const best = bestFor(attempts, m.id)
            return (
              <li key={m.id}>
                <button className="shift-item" onClick={() => nav(m.path)}>
                  <span className="shift-rail" aria-hidden>
                    <span className={`shift-dot${best?.passed ? ' done' : ''}`}>{i + 1}</span>
                  </span>
                  <span className="shift-body">
                    <span className="shift-phase">{m.phase}</span>
                    <span className="shift-title">{m.title}</span>
                    <span className="shift-blurb">{m.blurb}</span>
                    <span className="shift-meta">
                      <span>{m.minutes} min</span>
                      {m.vr && <span>VR ready</span>}
                      {best ? <span className={best.passed ? 'ok' : 'bad'}>Best {best.score}</span> : <span>Not started</span>}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </motion.ol>

        <motion.div className="hub-foot" variants={rise}>
          <Link to="/records" className="btn btn-ghost">Training records</Link>
          <span>{passedCount} of 4 modules passed</span>
        </motion.div>
      </motion.section>

      <footer className="hub-credit">Working demo prepared for NEXA by The Ingredient List</footer>
    </div>
  )
}

const rise = {
  hide: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: [0.2, 0.7, 0.1, 1] as const } },
}

// one long dolly in on load, then a slow orbit
function HeroCamera() {
  const t = useRef(0)
  const look = new THREE.Vector3(-1, 2.4, 0)
  useFrame(({ camera, size }, dt) => {
    t.current += dt
    const intro = Math.min(1, t.current / 4.5)
    const e = 1 - Math.pow(1 - intro, 3)
    const a = 0.72 + t.current * 0.025
    const r = THREE.MathUtils.lerp(56, 23, e)
    const h = THREE.MathUtils.lerp(16, 4.2, e)
    camera.position.set(Math.cos(a) * r - 2, h, Math.sin(a) * r)
    camera.lookAt(look)
    // push the truck to the right of frame, the copy sits on the left
    const pc = camera as THREE.PerspectiveCamera
    if (size.width > 900) pc.setViewOffset(size.width, size.height, -size.width * 0.17, 0, size.width, size.height)
    else if (pc.view) pc.clearViewOffset()
  })
  return null
}
