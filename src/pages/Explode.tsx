import * as THREE from 'three'
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CameraControls, ContactShadows, Environment, Lightformer, Text } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { Stage } from '../three/Stage'
import { PARTS, Pump, type PartId } from '../three/Pump'
import { concreteMaps } from '../three/textures'
import { FONT } from '../three/VRKit'
import { Panel, ScoreDial, Step, TopBar, useClock } from '../ui/Kit'
import { moduleById } from '../modules'
import { useProgress } from '../store/progress'
import './explode.css'

const MOD = moduleById('explode')
type Mode = 'explore' | 'strip' | 'build' | 'result'

export default function Explode() {
  const nav = useNavigate()
  const addAttempt = useProgress((s) => s.addAttempt)
  const [mode, setMode] = useState<Mode>('explore')
  const [explode, setExplode] = useState(0)
  const [running, setRunning] = useState(false)
  const [cutaway, setCutaway] = useState(false)
  const [sel, setSel] = useState<PartId | null>(null)
  const [hover, setHover] = useState<PartId | null>(null)
  const [removed, setRemoved] = useState<Set<PartId>>(new Set())
  const [mistakes, setMistakes] = useState<{ phase: 'strip' | 'build'; part: PartId; blocker: PartId }[]>([])
  const [nudge, setNudge] = useState<string | null>(null)
  const [secs, resetClock] = useClock(mode === 'strip' || mode === 'build')

  const info = PARTS.find((p) => p.id === sel)
  const cc = useRef<CameraControls>(null)
  useEffect(() => {
    const id = setTimeout(() => cc.current?.setLookAt(5.2, 3.6, 8.6, -0.6, 1.2, 0, false), 0)
    return () => clearTimeout(id)
  }, [])

  useEffect(() => {
    if (!nudge) return
    const t = setTimeout(() => setNudge(null), 2600)
    return () => clearTimeout(t)
  }, [nudge])

  const pick = (id: PartId) => {
    if (mode === 'explore') return setSel(id)
    if (mode === 'strip') {
      if (removed.has(id)) return
      // next part in teardown order that is still fitted
      const next = PARTS.find((p) => !removed.has(p.id))!
      if (next.id === id) {
        setRemoved((r) => new Set(r).add(id))
        setSel(id)
        if (removed.size + 1 === PARTS.length) setTimeout(() => setMode('build'), 900)
      } else {
        setMistakes((m) => [...m, { phase: 'strip', part: id, blocker: next.id }])
        setNudge(`${PARTS.find((p) => p.id === id)!.name} cannot come off yet. Something is still in the way.`)
      }
      return
    }
    if (mode === 'build') {
      if (!removed.has(id)) return
      // rebuild goes in reverse: the last part off goes back first
      const order = [...PARTS].reverse()
      const next = order.find((p) => removed.has(p.id))!
      if (next.id === id) {
        const r = new Set(removed)
        r.delete(id)
        setRemoved(r)
        setSel(id)
        if (r.size === 0) setTimeout(() => setMode('result'), 900)
      } else {
        setMistakes((m) => [...m, { phase: 'build', part: id, blocker: next.id }])
        setNudge(`${PARTS.find((p) => p.id === id)!.name} cannot go on yet. Check what sits underneath it.`)
      }
    }
  }

  const score = Math.max(0, 100 - mistakes.length * 6)
  const passed = score >= MOD.passMark

  const recorded = useRef(false)
  useEffect(() => {
    if (mode === 'result' && !recorded.current) {
      recorded.current = true
      addAttempt({
        module: 'explode',
        score,
        passed,
        seconds: Math.round(secs),
        notes: mistakes.slice(0, 6).map((m) => `${m.phase === 'strip' ? 'Tried to remove' : 'Tried to fit'} ${PARTS.find((p) => p.id === m.part)!.name.toLowerCase()} before ${PARTS.find((p) => p.id === m.blocker)!.name.toLowerCase()}`),
      })
    }
  }, [mode, score, passed, secs, mistakes, addAttempt])

  const startTask = () => {
    setExplode(0)
    setRunning(false)
    setCutaway(false)
    setRemoved(new Set())
    setMistakes([])
    setSel(null)
    resetClock()
    recorded.current = false
    setMode('strip')
  }

  return (
    <div className="module">
      <TopBar mod={MOD} secs={mode === 'strip' || mode === 'build' || mode === 'result' ? secs : undefined} />
      <div className="module-body">
        <div className="viewport ex-view">
          <Stage camera={{ position: [5.2, 3.6, 8.6], fov: 36 }} bloom={0.25}>
            <ClipOn />
            <Workshop />
            <group position={[0.5, 1.35, 0]}>
              <Pump explode={explode} removed={removed} running={running} cutaway={cutaway} selected={sel} hover={hover} onPick={pick} onHover={setHover} />
            </group>
            <CameraControls ref={cc} makeDefault minDistance={2.2} maxDistance={16} maxPolarAngle={Math.PI / 2 - 0.03} smoothTime={0.5} />
          </Stage>
          <AnimatePresence>
            {nudge && (
              <motion.div className="ex-nudge" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 10, opacity: 0 }}>
                {nudge}
              </motion.div>
            )}
          </AnimatePresence>
          {mode === 'explore' && (
            <div className="ex-controls">
              <label className="ex-slider">
                <span>Assembled</span>
                <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExplode(+e.target.value)} aria-label="Explode the pump" />
                <span>Exploded</span>
              </label>
              <button className={`tw-toggle${running ? ' on' : ''}`} aria-pressed={running} onClick={() => { setRunning((r) => !r); setExplode(0) }}>
                {running ? 'Stop pump' : 'Run pump'}
              </button>
              <button className={`tw-toggle${cutaway ? ' on' : ''}`} aria-pressed={cutaway} onClick={() => setCutaway((c) => !c)}>
                Cutaway
              </button>
            </div>
          )}
        </div>
        <Panel>
          <AnimatePresence mode="wait">
            {mode === 'explore' && (
              <Step k="explore">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">Workshop bay 2, 6/4 slurry pump</span>
                    <h2>Know the pump before you strip it</h2>
                    <p>Run it with the cutaway on to see the slurry path. Pull it apart with the slider and click any part to see what it does and what wears.</p>
                    <AnimatePresence mode="wait">
                      {info ? (
                        <Step k={info.id}>
                          <div className="callout">
                            <strong>{info.name}</strong>
                            <p style={{ margin: '2px 0 8px', color: 'var(--ink)' }}>{info.job}</p>
                            <span className="hint"><b>Check:</b> {info.wear}</span>
                          </div>
                        </Step>
                      ) : (
                        <Step k="none">
                          <p className="hint">Nothing selected. Click a part on the pump.</p>
                        </Step>
                      )}
                    </AnimatePresence>
                    <ol className="checklist">
                      {PARTS.map((p, i) => (
                        <li key={p.id}>
                          <button aria-current={sel === p.id} onClick={() => { setSel(p.id); if (explode < 0.5) setExplode(1) }} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)}>
                            <span className="num">{i + 1}</span>
                            <span>{p.name}</span>
                            <span />
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
                <div className="panel-foot">
                  <button className="btn btn-primary" onClick={startTask}>Start the strip-down</button>
                </div>
              </Step>
            )}
            {(mode === 'strip' || mode === 'build') && (
              <Step k={mode}>
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">{mode === 'strip' ? 'Pump is isolated, drained and locked out' : 'All parts on the bench'}</span>
                    <h2>{mode === 'strip' ? 'Take it apart in the right order' : 'Now build it back up'}</h2>
                    <p>{mode === 'strip' ? 'Click the part that comes off next. Wrong picks count against you.' : 'Click the part that goes back on next. Same rule.'}</p>
                    <div>
                      <span className="kicker">{mode === 'strip' ? removed.size : PARTS.length - removed.size} of {PARTS.length}</span>
                      <div className="meter" style={{ marginTop: 6 }}>
                        <div className="stripes" style={{ width: `${((mode === 'strip' ? removed.size : PARTS.length - removed.size) / PARTS.length) * 100}%` }} />
                      </div>
                    </div>
                    <ul className="ex-tray">
                      {(mode === 'strip' ? PARTS.filter((p) => removed.has(p.id)) : [...PARTS].reverse().filter((p) => !removed.has(p.id))).map((p) => (
                        <motion.li key={p.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>{p.name}</motion.li>
                      ))}
                    </ul>
                    <p className="hint">Wrong picks so far: {mistakes.length}</p>
                  </div>
                </div>
              </Step>
            )}
            {mode === 'result' && (
              <Step k="result">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">Strip-down and rebuild done</span>
                    <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
                      <ScoreDial score={score} pass={MOD.passMark} />
                      <p>{mistakes.length === 0 ? 'No wrong moves. You know this pump.' : `${mistakes.length} wrong ${mistakes.length === 1 ? 'move' : 'moves'}. Each one is a part forced or a seal damaged on the real job.`}</p>
                    </div>
                    <div className="callout">
                      <strong>The order</strong>
                      {PARTS.map((p) => p.name).join(', then ')}. Rebuild is the same list backwards.
                    </div>
                  </div>
                </div>
                <div className="panel-foot">
                  <button className="btn btn-ghost" onClick={() => nav('/')}>All modules</button>
                  <button className="btn btn-primary" onClick={startTask}>Try again</button>
                </div>
              </Step>
            )}
          </AnimatePresence>
        </Panel>
      </div>
    </div>
  )
}

function ClipOn() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.localClippingEnabled = true
  }, [gl])
  return null
}

function Workshop() {
  const floor = useMemo(() => new THREE.MeshStandardMaterial({ ...concreteMaps(4, '#9a9893'), roughness: 0.75 }), [])
  return (
    <group>
      <color attach="background" args={['#24282c']} />
      <fog attach="fog" args={['#24282c', 12, 30]} />
      <ambientLight intensity={0.25} />
      <spotLight position={[3, 7, 3]} angle={0.6} penumbra={0.7} intensity={70} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} color="#fff7ea" />
      <directionalLight position={[-5, 4, -3]} intensity={0.8} color="#a9c2d8" />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={3} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[8, 2, 1]} />
        <Lightformer form="rect" intensity={1.2} color="#ffd9a8" position={[6, 2, 2]} scale={[4, 3, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#a9c2d8" position={[-6, 2, -2]} scale={[4, 3, 1]} />
      </Environment>
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={floor} receiveShadow>
        <planeGeometry args={[40, 40]} />
      </mesh>
      {/* bay marking round the pump */}
      {[[-4, 0, 0.12, 6], [4.6, 0, 0.12, 6], [0.3, -3, 8.6, 0.12], [0.3, 3, 8.6, 0.12]].map(([x, z, w, d], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.005, z]}>
          <planeGeometry args={[w, d]} />
          <meshStandardMaterial color="#f2b705" roughness={0.8} />
        </mesh>
      ))}
      <ContactShadows position={[0.4, 0.01, 0]} scale={9} blur={2.2} opacity={0.6} far={3} />
      <Text font={FONT} fontSize={0.24} color="#f2b705" position={[0.3, 0.01, 2.62]} rotation={[-Math.PI / 2, 0, 0]} anchorX="center">
        Bay 2  Lock out before work
      </Text>
    </group>
  )
}
