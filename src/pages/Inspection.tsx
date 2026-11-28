import * as THREE from 'three'
import { AnimatePresence } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Billboard, CameraControls } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { TeleportTarget, XROrigin, useXR } from '@react-three/xr'
import { Stage } from '../three/Stage'
import { PitSite } from '../three/Site'
import { HaulTruck, INSPECTION_POINTS, type InspectionPoint, type TruckFault } from '../three/HaulTruck'
import { VRBoard, VRButton3D, VRText } from '../three/VRKit'
import { Panel, ScoreDial, Step, TopBar, useClock, SceneLoading, StartButton } from '../ui/Kit'
import { moduleById } from '../modules'
import { useProgress } from '../store/progress'

type Call = 'ok' | 'defect'
type Phase = 'brief' | 'walk' | 'signoff' | 'result'

const MOD = moduleById('inspection')
const OVERVIEW = { cam: [14, 6.5, 11] as const, target: [0.8, 2.2, 0] as const }

function rollFaults(): Set<TruckFault> {
  const ids = INSPECTION_POINTS.map((p) => p.id)
  const n = 3 + Math.floor(Math.random() * 3)
  const shuffled = [...ids].sort(() => Math.random() - 0.5)
  return new Set(shuffled.slice(0, n))
}

export default function Inspection() {
  const nav = useNavigate()
  const addAttempt = useProgress((s) => s.addAttempt)
  const [faults, setFaults] = useState(rollFaults)
  const [phase, setPhase] = useState<Phase>('brief')
  const [sel, setSel] = useState<TruckFault | null>(null)
  const [calls, setCalls] = useState<Partial<Record<TruckFault, Call>>>({})
  const [decision, setDecision] = useState<'service' | 'tagout' | null>(null)
  const [secs, resetClock] = useClock(phase === 'walk' || phase === 'signoff')
  const cc = useRef<CameraControls>(null)

  const point = INSPECTION_POINTS.find((p) => p.id === sel) ?? null
  const done = Object.keys(calls).length

  useEffect(() => {
    const c = cc.current
    if (!c) return
    if (point) {
      const [px, py, pz] = point.pos
      const [cx, cy, cz] = point.cam
      // back off a bit so the part sits in context
      c.setLookAt(px + (cx - px) * 1.5, py + (cy - py) * 1.3, pz + (cz - pz) * 1.5, px, py, pz, true)
    }
    else c.setLookAt(...OVERVIEW.cam, ...OVERVIEW.target, true)
  }, [point])

  const anyCritical = INSPECTION_POINTS.some((p) => p.critical && faults.has(p.id))
  const result = useMemo(() => {
    if (phase !== 'result') return null
    let pts = 0
    const notes: string[] = []
    let missedCritical = false
    for (const p of INSPECTION_POINTS) {
      const truth: Call = faults.has(p.id) ? 'defect' : 'ok'
      if (calls[p.id] === truth) pts += 8
      else {
        if (truth === 'defect' && p.critical) missedCritical = true
        notes.push(truth === 'defect' ? `Missed: ${p.title}` : `False defect: ${p.title}`)
      }
    }
    const rightCall = decision === (anyCritical ? 'tagout' : 'service')
    if (rightCall) pts += 20
    else notes.push(anyCritical ? 'Released a truck with a critical defect' : 'Tagged out a truck that was fit to run')
    const passed = pts >= MOD.passMark && !missedCritical && rightCall
    return { score: pts, passed, notes, missedCritical, rightCall }
  }, [phase, calls, decision, faults, anyCritical])

  useEffect(() => {
    if (result) addAttempt({ module: 'inspection', score: result.score, passed: result.passed, seconds: Math.round(secs), notes: result.notes })
    // record once per finished attempt
  }, [result])

  const advance = useRef<number | undefined>(undefined)
  const pick = (id: TruckFault | null) => {
    clearTimeout(advance.current)
    setSel(id)
  }
  const mark = (id: TruckFault, c: Call) => {
    const nextCalls = { ...calls, [id]: c }
    setCalls(nextCalls)
    // move on to the next unchecked point, unless the trainee picks one themselves first
    const next = INSPECTION_POINTS.find((p) => !nextCalls[p.id])
    clearTimeout(advance.current)
    advance.current = window.setTimeout(() => setSel(next ? next.id : null), 450)
  }

  const retry = () => {
    clearTimeout(advance.current)
    setFaults(rollFaults())
    setCalls({})
    setDecision(null)
    setSel(null)
    resetClock()
    setPhase('walk')
  }

  return (
    <div className="module">
      <TopBar mod={MOD} secs={phase === 'brief' ? undefined : secs} />
      <div className="module-body">
        <div className="viewport">
          <Stage camera={{ position: [24, 9, 18], fov: 38 }}>
            <Scene
              faults={faults}
              calls={calls}
              sel={sel}
              onSelect={(id) => phase === 'walk' && pick(id)}
              active={phase === 'walk'}
              cc={cc}
              onMark={mark}
              phase={phase}
              done={done}
              onSignoff={() => setPhase('signoff')}
            />
          </Stage>
          <SceneLoading />
          {phase === 'walk' && (
            <div className="overlay-chip">
              <span><kbd>Drag</kbd> look round</span>
              <span><kbd>Scroll</kbd> zoom</span>
              <span><kbd>Click</kbd> a marker to inspect</span>
            </div>
          )}
        </div>
        <Panel>
          <AnimatePresence mode="wait">
            {phase === 'brief' && (
              <Step k="brief">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">Start of day shift, ready line</span>
                    <h2>Walk round truck 214 before you take it</h2>
                    <p>Ten points to check. Some are fine, some are not, and they change every attempt. Mark each one, then decide if the truck can go into service.</p>
                    <div className="callout">
                      <strong>Critical items</strong>
                      Tyres, wheel nuts, shutdown, extinguisher and mirrors. Miss a critical defect and the check fails, whatever the score.
                    </div>
                    <p className="hint">Pass mark {MOD.passMark}. About {MOD.minutes} minutes.</p>
                  </div>
                </div>
                <div className="panel-foot">
                  <StartButton onClick={() => setPhase('walk')}>Start walk-round</StartButton>
                </div>
              </Step>
            )}

            {phase === 'walk' && (
              <Step k="walk">
                <div className="panel-scroll">
                  <div className="step">
                    <div>
                      <span className="kicker">{done} of 10 checked</span>
                      <div className="meter" style={{ marginTop: 6 }}>
                        <div className="stripes" style={{ width: `${done * 10}%` }} />
                      </div>
                    </div>
                    {point ? <PointCard key={point.id} p={point} call={calls[point.id]} onMark={mark} onBack={() => pick(null)} /> : null}
                    <ol className="checklist">
                      {INSPECTION_POINTS.map((p, i) => (
                        <li key={p.id}>
                          <button aria-current={sel === p.id} onClick={() => pick(p.id)}>
                            <span className="num">{i + 1}</span>
                            <span>{p.title}</span>
                            {calls[p.id] === 'ok' && <span className="tag tag-ok">Fine</span>}
                            {calls[p.id] === 'defect' && <span className="tag tag-bad">Defect</span>}
                            {!calls[p.id] && (p.critical ? <span className="tag tag-crit">Critical</span> : <span className="tag tag-todo">To check</span>)}
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
                <div className="panel-foot">
                  <button className="btn btn-dark" disabled={done < 10} onClick={() => { pick(null); setPhase('signoff') }}>
                    {done < 10 ? `${10 - done} left to check` : 'Go to sign-off'}
                  </button>
                </div>
              </Step>
            )}

            {phase === 'signoff' && (
              <Step k="signoff">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">Sign-off</span>
                    <h2>Can truck 214 go into service?</h2>
                    <p>You reported {Object.values(calls).filter((c) => c === 'defect').length} defects. Any critical defect means the truck is tagged out and stays on the ready line.</p>
                    <div style={{ display: 'grid', gap: 10, marginTop: 6 }}>
                      <button className="btn btn-go" onClick={() => { setDecision('service'); setPhase('result') }}>Fit for service</button>
                      <button className="btn btn-stop" onClick={() => { setDecision('tagout'); setPhase('result') }}>Tag out, not fit</button>
                    </div>
                  </div>
                </div>
                <div className="panel-foot">
                  <button className="btn btn-ghost" onClick={() => setPhase('walk')}>Back to the checklist</button>
                </div>
              </Step>
            )}

            {phase === 'result' && result && (
              <Step k="result">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">Result, {Math.floor(secs / 60)} min {Math.floor(secs % 60)} s</span>
                    <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
                      <ScoreDial score={result.score} pass={MOD.passMark} passed={result.passed} />
                      <p>{result.passed ? 'Good walk-round. Truck 214 is in the state you said it was.' : result.missedCritical ? 'A critical defect got past you. On site that truck would have been released.' : 'Close. Go through what you missed and run it again with new faults.'}</p>
                    </div>
                    <ul className="results">
                      {INSPECTION_POINTS.map((p) => {
                        const truth: Call = faults.has(p.id) ? 'defect' : 'ok'
                        const right = calls[p.id] === truth
                        return (
                          <li key={p.id}>
                            <span className="mark" style={{ background: right ? 'var(--go)' : 'var(--stop)' }}>{right ? '✓' : '✕'}</span>
                            <div>
                              <b>{p.title}</b>
                              <p style={{ margin: 0 }}>{truth === 'defect' ? p.defect : 'No defect. ' + p.check}</p>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                </div>
                <div className="panel-foot">
                  <button className="btn btn-ghost" onClick={() => nav('/')}>All modules</button>
                  <button className="btn btn-primary" onClick={retry}>New truck, try again</button>
                </div>
              </Step>
            )}
          </AnimatePresence>
        </Panel>
      </div>
    </div>
  )
}

function PointCard({ p, call, onMark, onBack }: { p: InspectionPoint; call?: Call; onMark: (id: TruckFault, c: Call) => void; onBack: () => void }) {
  return (
    <Step k={p.id}>
      <div className="callout" style={{ display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <strong>{p.title}</strong>
          <button className="hint" onClick={onBack} style={{ textDecoration: 'underline' }}>Overview</button>
        </div>
        <span style={{ fontSize: 15 }}>{p.check}</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-go" style={{ flex: 1, opacity: call === 'defect' ? 0.5 : 1 }} onClick={() => onMark(p.id, 'ok')}>Looks fine</button>
          <button className="btn btn-stop" style={{ flex: 1, opacity: call === 'ok' ? 0.5 : 1 }} onClick={() => onMark(p.id, 'defect')}>Report defect</button>
        </div>
      </div>
    </Step>
  )
}

type SceneProps = {
  faults: Set<TruckFault>
  calls: Partial<Record<TruckFault, Call>>
  sel: TruckFault | null
  onSelect: (id: TruckFault) => void
  onMark: (id: TruckFault, c: Call) => void
  active: boolean
  cc: React.RefObject<CameraControls | null>
  phase: Phase
  done: number
  onSignoff: () => void
}

function Scene({ faults, calls, sel, onSelect, onMark, active, cc, phase, done, onSignoff }: SceneProps) {
  const inXR = useXR((s) => !!s.session)
  const [origin, setOrigin] = useState(() => new THREE.Vector3(10, 0, 1.5))
  const point = INSPECTION_POINTS.find((p) => p.id === sel)
  return (
    <>
      <PitSite />
      <HaulTruck faults={faults} />
      {(active || inXR) &&
        INSPECTION_POINTS.map((p, i) => (sel === p.id && !inXR ? null : <Marker key={p.id} p={p} n={i + 1} state={calls[p.id]} selected={sel === p.id} onClick={() => onSelect(p.id)} />))}
      {!inXR && (
        <CameraControls
          ref={cc}
          makeDefault
          minDistance={1.2}
          maxDistance={34}
          maxPolarAngle={Math.PI / 2 - 0.04}
          smoothTime={0.55}
        />
      )}
      <IntroOrbit cc={cc} on={phase === 'brief'} />

      {/* headset rig */}
      <XROrigin position={origin} rotation={[0, Math.PI / 2, 0]} />
      <TeleportTarget onTeleport={(p) => setOrigin(p.clone())}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <planeGeometry args={[40, 40]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </TeleportTarget>
      {inXR && (
        <VRBoard position={[origin.x - 0.9, 1.3, origin.z - 0.6]} rotation={[-0.35, Math.PI / 2 + 0.25, 0]} width={0.9} height={point ? 0.5 : 0.36}>
          {point ? (
            <>
              <VRText position={[-0.4, 0.2, 0]} size={0.055}>{point.title}</VRText>
              <VRText position={[-0.4, 0.12, 0]} size={0.033} maxWidth={0.8} body>{point.check}</VRText>
              <VRButton3D label="Looks fine" tone="go" position={[-0.2, -0.15, 0]} onClick={() => onMark(point.id, 'ok')} />
              <VRButton3D label="Report defect" tone="stop" position={[0.2, -0.15, 0]} onClick={() => onMark(point.id, 'defect')} />
            </>
          ) : (
            <>
              <VRText position={[-0.4, 0.14, 0]} size={0.05}>{phase === 'brief' ? 'Walk round truck 214' : `${done} of 10 checked`}</VRText>
              <VRText position={[-0.4, 0.06, 0]} size={0.03} maxWidth={0.8} body>
                {phase === 'brief' ? 'Start from the panel on your computer, or press start here.' : 'Point at a marker and pull the trigger. Push the thumbstick forward to teleport.'}
              </VRText>
              {done === 10 && phase === 'walk' && <VRButton3D label="Go to sign-off" tone="hivis" position={[0, -0.1, 0]} width={0.4} onClick={onSignoff} />}
            </>
          )}
        </VRBoard>
      )}
    </>
  )
}

// slow drift round the truck while the brief is up
function IntroOrbit({ cc, on }: { cc: React.RefObject<CameraControls | null>; on: boolean }) {
  const t = useRef(0)
  const started = useRef(false)
  useFrame((_, dt) => {
    const c = cc.current
    if (!c) return
    if (on) {
      if (!started.current) {
        c.setLookAt(...OVERVIEW.cam, ...OVERVIEW.target, true)
        started.current = true
      }
      t.current += dt
      if (t.current > 1.6) c.rotate(dt * 0.06, 0, false)
    } else if (started.current) {
      started.current = false
      c.setLookAt(...OVERVIEW.cam, ...OVERVIEW.target, true)
    }
  })
  return null
}

function markerPos(p: InspectionPoint): [number, number, number] {
  const a = new THREE.Vector3(...p.pos)
  const d = new THREE.Vector3(...p.cam).sub(a).normalize().multiplyScalar(0.22)
  return a.add(d).toArray() as [number, number, number]
}

function Marker({ p, n, state, selected, onClick }: { p: InspectionPoint; n: number; state?: Call; selected: boolean; onClick: () => void }) {
  const ring = useRef<THREE.Mesh>(null)
  const [hover, setHover] = useState(false)
  const color = state === 'ok' ? '#2e8b57' : state === 'defect' ? '#c8372d' : '#f2b705'
  useFrame(({ clock }) => {
    if (!ring.current) return
    const s = state ? 1 : 1 + Math.sin(clock.elapsedTime * 3 + n) * 0.12
    const target = (selected ? 1.35 : hover ? 1.2 : 1) * s
    ring.current.scale.setScalar(THREE.MathUtils.lerp(ring.current.scale.x, target, 0.2))
  })
  useEffect(() => {
    document.body.style.cursor = hover ? 'pointer' : ''
    return () => void (document.body.style.cursor = '')
  }, [hover])
  return (
    <Billboard position={markerPos(p)}>
      <group
        onClick={(e) => {
          e.stopPropagation()
          onClick()
        }}
        onPointerOver={(e) => {
          e.stopPropagation()
          setHover(true)
        }}
        onPointerOut={() => setHover(false)}
      >
        <mesh ref={ring} renderOrder={10}>
          <ringGeometry args={[0.11, 0.15, 40]} />
          <meshBasicMaterial color={color} depthTest={!selected} transparent toneMapped={false} />
        </mesh>
        <mesh renderOrder={10}>
          <circleGeometry args={[selected ? 0.07 : 0.05, 24]} />
          <meshBasicMaterial color={selected ? '#ffffff' : color} depthTest={!selected} transparent toneMapped={false} />
        </mesh>
        {/* bigger invisible hit area */}
        <mesh>
          <circleGeometry args={[0.22, 16]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
    </Billboard>
  )
}
