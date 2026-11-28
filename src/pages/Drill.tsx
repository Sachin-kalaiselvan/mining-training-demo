import * as THREE from 'three'
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFrame, useThree } from '@react-three/fiber'
import { XROrigin, useXR, useXRControllerLocomotion } from '@react-three/xr'
import { Stage } from '../three/Stage'
import { CHAMBER_DOOR, JUNCTION_Z, Mine, WRONG_LINE_X, clampToWalkable } from '../three/Tunnel'
import { VRBoard, VRButton3D, VRText } from '../three/VRKit'
import { Panel, ScoreDial, Step, TopBar, fmtTime, SceneLoading, StartButton } from '../ui/Kit'
import { moduleById } from '../modules'
import { useProgress } from '../store/progress'
import './drill.css'

const MOD = moduleById('drill')
const RESCUER_SECS = 150 // compressed, real units give ~30 min
const COLLAPSE_DOSE = 100

type Phase = 'brief' | 'working' | 'alarm' | 'escape' | 'chamber' | 'result'

type Live = {
  t: number // seconds since start
  alarmAt: number
  donnedAt: number | null
  dose: number
  air: number
  wrongWay: boolean
  pos: THREE.Vector3
  smoke: number
}

export default function Drill() {
  const nav = useNavigate()
  const addAttempt = useProgress((s) => s.addAttempt)
  const [phase, setPhase] = useState<Phase>('brief')
  const [snap, setSnap] = useState({ ch4: 0.2, co: 4, o2: 20.9, dose: 0, air: RESCUER_SECS, t: 0, dist: 60, smoke: 0 })
  const [donned, setDonned] = useState(false)
  const [doorShut, setDoorShut] = useState(false)
  const [called, setCalled] = useState(false)
  const [outcome, setOutcome] = useState<'safe' | 'collapsed' | 'air' | null>(null)
  const live = useRef<Live>({ t: 0, alarmAt: 6, donnedAt: null, dose: 0, air: RESCUER_SECS, wrongWay: false, pos: new THREE.Vector3(0, 0, 3), smoke: 0 })
  const [attemptKey, setAttemptKey] = useState(0)

  const running = phase === 'working' || phase === 'alarm' || phase === 'escape' || phase === 'chamber'

  // world tick, ~10 Hz is plenty for the logic
  useEffect(() => {
    if (!running) return
    let last = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      const dt = (now - last) / 1000
      last = now
      const L = live.current
      L.t += dt
      const since = Math.max(0, L.t - L.alarmAt)
      const ch4 = phase === 'working' ? 0.2 + L.t * 0.08 : Math.min(2.1, 0.2 + L.alarmAt * 0.08 + since * 0.07)
      const coAmbient = phase === 'working' ? 4 : Math.min(400, 4 + since * 9)
      // near the face and down the barricaded drive it is worse
      const local = THREE.MathUtils.clamp((L.pos.z + 20) / 26, 0, 1) * 0.6 + (L.pos.x > WRONG_LINE_X ? 0.9 : 0) + 0.35
      const co = coAmbient * local
      L.smoke = phase === 'working' ? 0 : THREE.MathUtils.clamp(since / 40, 0, 1) * Math.min(1, local)
      if (L.donnedAt === null && phase !== 'working') L.dose += (co / 220) * dt * 4
      if (L.donnedAt !== null) L.air = Math.max(0, RESCUER_SECS - (L.t - L.donnedAt))
      if (L.pos.x > WRONG_LINE_X) L.wrongWay = true
      const dist = L.pos.distanceTo(CHAMBER_DOOR)

      setSnap({ ch4, co, o2: 20.9 - Math.min(2, since * 0.03), dose: L.dose, air: L.air, t: L.t, dist, smoke: L.smoke })

      if (phase === 'working' && L.t >= L.alarmAt) setPhase('alarm')
      if (L.dose >= COLLAPSE_DOSE) {
        setOutcome('collapsed')
        setPhase('result')
      } else if (L.donnedAt !== null && L.air <= 0 && phase !== 'chamber') {
        setOutcome('air')
        setPhase('result')
      } else if (phase === 'escape' && dist < 3.2) setPhase('chamber')
    }, 100)
    return () => clearInterval(id)
  }, [running, phase])

  const don = () => {
    if (donned) return
    live.current.donnedAt = live.current.t
    setDonned(true)
    setPhase('escape')
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.key === 'r' || e.key === 'R') && phase === 'alarm') don()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  useEffect(() => {
    if (doorShut && called && phase === 'chamber') {
      setOutcome('safe')
      setPhase('result')
    }
  }, [doorShut, called, phase])

  const result = useMemo(() => {
    if (phase !== 'result') return null
    const L = live.current
    const notes: string[] = []
    let score = 0
    const donSecs = L.donnedAt === null ? null : L.donnedAt - L.alarmAt
    if (donSecs !== null) {
      const p = Math.round(30 * THREE.MathUtils.clamp(1 - (donSecs - 12) / 30, 0, 1))
      score += p
      if (p < 30) notes.push(`Self-rescuer took ${Math.round(donSecs)} s, aim for under 12 s`)
    } else notes.push('Self-rescuer never fitted')
    if (outcome === 'safe') {
      score += 40
      const escapeSecs = L.t - L.alarmAt
      const bonus = Math.round(20 * THREE.MathUtils.clamp(1 - (escapeSecs - 60) / 90, 0, 1))
      score += bonus
      if (bonus < 15) notes.push('Slow to the chamber, move with purpose')
      if (doorShut) score += 5
      if (called) score += 5
    } else notes.push(outcome === 'collapsed' ? 'Overcome by CO before fitting the self-rescuer' : 'Self-rescuer ran out before you reached the chamber')
    if (L.wrongWay) {
      score = Math.max(0, score - 20)
      notes.push('Went past the barricade into bad ground')
    }
    const passed = outcome === 'safe' && score >= MOD.passMark
    return { score: Math.min(100, score), passed, notes, donSecs, total: L.t - L.alarmAt }
  }, [phase, outcome, doorShut, called])

  useEffect(() => {
    if (result) addAttempt({ module: 'drill', score: result.score, passed: result.passed, seconds: Math.round(result.total), notes: result.notes })
  }, [result, addAttempt])

  const restart = () => {
    live.current = { t: 0, alarmAt: 5 + Math.random() * 4, donnedAt: null, dose: 0, air: RESCUER_SECS, wrongWay: false, pos: new THREE.Vector3(0, 0, 3), smoke: 0 }
    setDonned(false)
    setDoorShut(false)
    setCalled(false)
    setOutcome(null)
    setAttemptKey((k) => k + 1)
    setPhase('working')
  }

  const alarmOn = phase === 'alarm' || phase === 'escape' || (phase === 'chamber' && !doorShut)
  const canMove = phase === 'working' || phase === 'alarm' || phase === 'escape' || phase === 'chamber'

  return (
    <div className="module">
      <TopBar mod={MOD} secs={phase === 'brief' ? undefined : snap.t} />
      <div className="module-body">
        <div className="viewport drill-view">
          <Stage camera={{ position: [0, 1.7, 3], fov: 70 }} bloom={0.9} ao={false}>
            <Mine powerOn={phase === 'brief' || phase === 'working'} alarm={alarmOn} smoke={snap.smoke} />
            <Player key={attemptKey} live={live} canMove={canMove} />
            <VRHud phase={phase} snap={snap} onDon={don} onDoor={() => setDoorShut(true)} onCall={() => setCalled(true)} doorShut={doorShut} called={called} onStart={restart} />
          </Stage>
          <SceneLoading />
          <div className="co-haze" style={{ opacity: Math.min(0.85, (snap.dose / COLLAPSE_DOSE) * 0.9) }} />
          {phase !== 'brief' && phase !== 'result' && <GasMonitor snap={snap} alarm={alarmOn} />}
          {canMove && (
            <div className="overlay-chip">
              <span><kbd>W A S D</kbd> walk</span>
              <span><kbd>Shift</kbd> hurry</span>
              <span><kbd>Drag</kbd> look</span>
              {phase === 'alarm' && <span><kbd>R</kbd> fit self-rescuer</span>}
            </div>
          )}
        </div>
        <Panel>
          <AnimatePresence mode="wait">
            {phase === 'brief' && (
              <Step k="brief">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">Level 4, main drive, near the face</span>
                    <h2>Know what to do when the alarm goes</h2>
                    <p>You are working at the face. At some point your gas monitor will alarm and the power will trip. Smoke will start coming down the drive.</p>
                    <ol className="drill-steps">
                      <li>Fit your self-rescuer straight away. Every breath before it is on counts.</li>
                      <li>Follow the green reflectors and escape route signs.</li>
                      <li>Get into the refuge chamber, shut the door, call control.</li>
                    </ol>
                    <p className="hint">Self-rescuer supply is compressed to {RESCUER_SECS / 60 | 0} min {RESCUER_SECS % 60} s for the drill. Pass mark {MOD.passMark}.</p>
                  </div>
                </div>
                <div className="panel-foot">
                  <StartButton onClick={restart}>Start the shift</StartButton>
                </div>
              </Step>
            )}
            {phase === 'working' && (
              <Step k="working">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">Normal shift</span>
                    <h2>Have a look around the face</h2>
                    <p>Get used to moving. Lights, vent duct and the roof bolts are all where you would expect them.</p>
                  </div>
                </div>
              </Step>
            )}
            {phase === 'alarm' && (
              <Step k="alarm">
                <div className="panel-scroll">
                  <div className="step">
                    <motion.span className="kicker" style={{ color: 'var(--stop)' }} animate={{ opacity: [1, 0.3, 1] }} transition={{ repeat: Infinity, duration: 0.8 }}>Gas alarm, power tripped</motion.span>
                    <h2>Fit your self-rescuer now</h2>
                    <p>CO is climbing. You are breathing it until the mouthpiece is in.</p>
                    <div className="meter"><div style={{ width: `${Math.min(100, snap.dose)}%`, background: 'var(--stop)' }} /></div>
                    <p className="hint">CO dose taken in</p>
                  </div>
                </div>
                <div className="panel-foot">
                  <button className="btn btn-stop" onClick={don}>Fit self-rescuer</button>
                </div>
              </Step>
            )}
            {phase === 'escape' && (
              <Step k="escape">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">Self-rescuer on</span>
                    <h2>Get to the refuge chamber</h2>
                    <p>{snap.dist > 40 ? 'Head down the drive, away from the smoke.' : live.current.pos.z < JUNCTION_Z + 4 ? 'At the junction. Which way do the signs point?' : 'Keep following the green reflectors.'}</p>
                    <div className="stat-row">
                      <div><span>Air left</span><strong>{fmtTime(snap.air)}</strong></div>
                      <div><span>To chamber</span><strong>{Math.round(snap.dist)} m</strong></div>
                    </div>
                    <div className="meter"><div style={{ width: `${(snap.air / RESCUER_SECS) * 100}%`, background: snap.air < 40 ? 'var(--stop)' : 'var(--go)' }} /></div>
                  </div>
                </div>
              </Step>
            )}
            {phase === 'chamber' && (
              <Step k="chamber">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker" style={{ color: 'var(--go)' }}>At the refuge chamber</span>
                    <h2>Seal up and report in</h2>
                    <p>Inside, the chamber has its own air. Shut the door to keep smoke out, then tell control who you are and where.</p>
                    <div style={{ display: 'grid', gap: 10 }}>
                      <button className="btn btn-dark" disabled={doorShut} onClick={() => setDoorShut(true)}>{doorShut ? 'Door sealed' : 'Shut and seal the door'}</button>
                      <button className="btn btn-dark" disabled={called || !doorShut} onClick={() => setCalled(true)}>{called ? 'Control has your name' : 'Call control'}</button>
                    </div>
                  </div>
                </div>
              </Step>
            )}
            {phase === 'result' && result && (
              <Step k="result">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">{outcome === 'safe' ? 'You made it' : 'You did not make it out'}</span>
                    <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
                      <ScoreDial score={result.score} pass={MOD.passMark} passed={result.passed} />
                      <div className="stat-col">
                        <div><span>Self-rescuer fitted in</span><strong>{result.donSecs === null ? 'never' : `${Math.round(result.donSecs)} s`}</strong></div>
                        <div><span>Alarm to chamber</span><strong>{outcome === 'safe' ? fmtTime(result.total) : 'not reached'}</strong></div>
                      </div>
                    </div>
                    {result.notes.length ? (
                      <ul className="results">
                        {result.notes.map((n) => (
                          <li key={n}><span className="mark" style={{ background: 'var(--stop)' }}>!</span><p style={{ margin: 0 }}>{n}</p></li>
                        ))}
                      </ul>
                    ) : (
                      <p>Clean escape. Fast fit, right route, chamber sealed and reported.</p>
                    )}
                  </div>
                </div>
                <div className="panel-foot">
                  <button className="btn btn-ghost" onClick={() => nav('/')}>All modules</button>
                  <button className="btn btn-primary" onClick={restart}>Run the drill again</button>
                </div>
              </Step>
            )}
          </AnimatePresence>
        </Panel>
      </div>
    </div>
  )
}

function GasMonitor({ snap, alarm }: { snap: { ch4: number; co: number; o2: number }; alarm: boolean }) {
  const bad = (v: number, lim: number) => (v >= lim ? ' over' : '')
  return (
    <motion.div className={`gasmon${alarm ? ' alarm' : ''}`} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
      <div className="gasmon-head">
        <span>Gas monitor</span>
        <i aria-hidden />
      </div>
      <div className="gasmon-rows">
        <div className={bad(snap.ch4, 1)}><span>CH₄</span><strong>{snap.ch4.toFixed(2)}</strong><em>% vol</em></div>
        <div className={bad(snap.co, 30)}><span>CO</span><strong>{Math.round(snap.co)}</strong><em>ppm</em></div>
        <div className={snap.o2 < 19.5 ? ' over' : ''}><span>O₂</span><strong>{snap.o2.toFixed(1)}</strong><em>% vol</em></div>
      </div>
    </motion.div>
  )
}

const keys: Record<string, boolean> = {}

function Player({ live, canMove }: { live: React.RefObject<Live>; canMove: boolean }) {
  const { camera, gl } = useThree()
  const inXR = useXR((s) => !!s.session)
  const origin = useRef<THREE.Group>(null)
  const yaw = useRef(0)
  const pitch = useRef(0)
  const lamp = useRef<THREE.SpotLight>(null)
  const lampTarget = useMemo(() => new THREE.Object3D(), [])
  const bob = useRef(0)

  useXRControllerLocomotion(origin, { speed: 1.8 })

  useEffect(() => {
    camera.position.set(0, 1.7, 3)
    yaw.current = 0
    pitch.current = 0
    const el = gl.domElement
    let drag = false
    let lx = 0
    let ly = 0
    const down = (e: PointerEvent) => {
      drag = true
      lx = e.clientX
      ly = e.clientY
    }
    const up = () => (drag = false)
    const move = (e: PointerEvent) => {
      if (!drag) return
      yaw.current -= (e.clientX - lx) * 0.004
      pitch.current = THREE.MathUtils.clamp(pitch.current - (e.clientY - ly) * 0.004, -1.2, 1.2)
      lx = e.clientX
      ly = e.clientY
    }
    const kd = (e: KeyboardEvent) => (keys[e.code] = true)
    const ku = (e: KeyboardEvent) => (keys[e.code] = false)
    el.addEventListener('pointerdown', down)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointermove', move)
    window.addEventListener('keydown', kd)
    window.addEventListener('keyup', ku)
    return () => {
      el.removeEventListener('pointerdown', down)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('keydown', kd)
      window.removeEventListener('keyup', ku)
    }
  }, [camera, gl])

  useFrame((_, dt) => {
    const L = live.current
    if (!inXR) {
      const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0)
      const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0)
      const speed = keys.ShiftLeft || keys.ShiftRight ? 3.4 : 1.9
      const pos = L.pos
      if (canMove && (f || s)) {
        const fw = new THREE.Vector3(-Math.sin(yaw.current), 0, -Math.cos(yaw.current))
        const rt = new THREE.Vector3(Math.cos(yaw.current), 0, -Math.sin(yaw.current))
        pos.addScaledVector(fw, f * speed * dt).addScaledVector(rt, s * speed * dt)
        clampToWalkable(pos)
        bob.current += dt * speed * 3.2
      }
      camera.position.set(pos.x, 1.68 + Math.sin(bob.current) * 0.03, pos.z)
      camera.rotation.set(pitch.current, yaw.current, 0, 'YXZ')
    } else {
      const w = new THREE.Vector3()
      camera.getWorldPosition(w)
      L.pos.set(w.x, 0, w.z)
    }
    // cap lamp sits on the helmet and looks where you look
    if (lamp.current) {
      const w = new THREE.Vector3()
      camera.getWorldPosition(w)
      lamp.current.position.copy(w).add(new THREE.Vector3(0, 0.12, 0))
      const d = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()))
      lampTarget.position.copy(w).addScaledVector(d, 6)
      lampTarget.updateMatrixWorld()
    }
  })

  return (
    <>
      <XROrigin ref={origin} position={[0, 0, 3]} />
      <primitive object={lampTarget} />
      <spotLight ref={lamp} target={lampTarget} angle={0.42} penumbra={0.55} intensity={38} distance={26} decay={1.6} color="#fff4e0" castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} />
    </>
  )
}

function VRHud({ phase, snap, onDon, onDoor, onCall, doorShut, called, onStart }: { phase: Phase; snap: { ch4: number; co: number; air: number; dist: number }; onDon: () => void; onDoor: () => void; onCall: () => void; doorShut: boolean; called: boolean; onStart: () => void }) {
  const inXR = useXR((s) => !!s.session)
  const g = useRef<THREE.Group>(null)
  useFrame(({ camera }) => {
    if (!g.current) return
    // lazy follow, sits low in view like a wrist display
    const w = new THREE.Vector3()
    camera.getWorldPosition(w)
    const q = camera.getWorldQuaternion(new THREE.Quaternion())
    const e = new THREE.Euler().setFromQuaternion(q, 'YXZ')
    const fw = new THREE.Vector3(-Math.sin(e.y), 0, -Math.cos(e.y))
    const target = w.clone().addScaledVector(fw, 0.7).add(new THREE.Vector3(0, -0.35, 0))
    g.current.position.lerp(target, 0.08)
    g.current.rotation.set(-0.5, e.y, 0)
  })
  if (!inXR) return null
  return (
    <group ref={g}>
      <VRBoard position={[0, 0, 0]} width={0.62} height={0.36}>
        {phase === 'brief' && (
          <>
            <VRText position={[-0.28, 0.13, 0]} size={0.045}>Gas alarm and escape</VRText>
            <VRButton3D label="Start the shift" tone="hivis" position={[0, -0.08, 0]} width={0.36} onClick={onStart} />
          </>
        )}
        {(phase === 'working' || phase === 'alarm' || phase === 'escape') && (
          <>
            <VRText position={[-0.28, 0.14, 0]} size={0.036} color={snap.co > 30 ? '#c8372d' : '#1b1f23'}>{`CH4 ${snap.ch4.toFixed(2)} %   CO ${Math.round(snap.co)} ppm`}</VRText>
            {phase === 'alarm' && <VRButton3D label="Fit self-rescuer" tone="stop" position={[0, -0.06, 0]} width={0.4} onClick={onDon} />}
            {phase === 'escape' && <VRText position={[-0.28, 0.06, 0]} size={0.034} body>{`Air ${fmtTime(snap.air)}   Chamber ${Math.round(snap.dist)} m`}</VRText>}
          </>
        )}
        {phase === 'chamber' && (
          <>
            <VRButton3D label={doorShut ? 'Door sealed' : 'Seal the door'} tone="dark" position={[0, 0.04, 0]} width={0.4} onClick={onDoor} />
            <VRButton3D label={called ? 'Control told' : 'Call control'} tone="go" position={[0, -0.08, 0]} width={0.4} onClick={onCall} />
          </>
        )}
        {phase === 'result' && <VRText position={[-0.28, 0.1, 0]} size={0.04}>Drill over, see the results panel</VRText>}
      </VRBoard>
    </group>
  )
}
