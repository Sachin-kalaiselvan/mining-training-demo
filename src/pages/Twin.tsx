import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CameraControls } from '@react-three/drei'
import { Stage } from '../three/Stage'
import { PitSite } from '../three/Site'
import { COMP_FOCUS, Conveyor } from '../three/Conveyor'
import { ACTIONS, COMPONENTS, FAULTS, SENSORS, level, newSim, step, type ActionId, type ComponentId, type SimState } from '../twin/sim'
import { Panel, ScoreDial, Step, TopBar, fmtTime, SceneLoading, StartButton } from '../ui/Kit'
import { moduleById } from '../modules'
import { useProgress } from '../store/progress'
import './twin.css'

const MOD = moduleById('twin')
type Phase = 'brief' | 'live' | 'result'
type LogItem = { t: number; text: string; tone: 'info' | 'warn' | 'trip' | 'you' }

export default function Twin() {
  const nav = useNavigate()
  const addAttempt = useProgress((s) => s.addAttempt)
  const [phase, setPhase] = useState<Phase>('brief')
  const [sim, setSim] = useState<SimState>(newSim)
  const [speed, setSpeed] = useState(1)
  const [heat, setHeat] = useState(false)
  const [sel, setSel] = useState<ComponentId | null>(null)
  const [action, setAction] = useState<ActionId | null>(null)
  const [log, setLog] = useState<LogItem[]>([])
  const [falseAlarms, setFalseAlarms] = useState(0)
  const [report, setReport] = useState<{ comp: ComponentId; action: ActionId; severity: number; tripped: boolean; t: number } | null>(null)
  const cc = useRef<CameraControls>(null)
  const warned = useRef<Set<string>>(new Set())

  // sim loop, 5 ticks a second
  useEffect(() => {
    if (phase !== 'live') return
    const id = setInterval(() => setSim((s) => step(s, 0.2 * speed)), 200)
    return () => clearInterval(id)
  }, [phase, speed])

  // alarm log from the sensors
  useEffect(() => {
    if (phase !== 'live') return
    for (const d of SENSORS) {
      const lv = level(d, sim.values[d.id])
      const key = `${d.id}-${lv}`
      if (lv !== 'ok' && !warned.current.has(key)) {
        warned.current.add(key)
        setLog((l) => [{ t: sim.t, text: `${d.label} ${lv === 'trip' ? 'at trip limit' : 'above alarm'}: ${sim.values[d.id].toFixed(d.digits)} ${d.unit}`, tone: lv }, ...l])
      }
    }
    if (sim.tripped && !warned.current.has('tripped')) {
      warned.current.add('tripped')
      setLog((l) => [{ t: sim.t, text: 'Conveyor tripped on protection. Unplanned stop.', tone: 'trip' }, ...l])
    }
  }, [sim, phase])

  useEffect(() => {
    const c = cc.current
    if (!c) return
    if (sel) c.setLookAt(...COMP_FOCUS[sel].cam, ...COMP_FOCUS[sel].pos, true)
    else c.setLookAt(21, 9.5, 18, 2, 3.2, 0, true)
  }, [sel, phase])

  const submit = () => {
    if (!sel || !action) return
    if (sim.severity === 0 && action !== 'monitor') {
      setFalseAlarms((n) => n + 1)
      setLog((l) => [{ t: sim.t, text: `You reported ${COMPONENTS.find((c) => c.id === sel)!.label.toLowerCase()}. Maintenance found nothing wrong.`, tone: 'you' }, ...l])
      setAction(null)
      return
    }
    if (action === 'monitor') {
      setLog((l) => [{ t: sim.t, text: `Watching ${COMPONENTS.find((c) => c.id === sel)!.label.toLowerCase()}.`, tone: 'you' }, ...l])
      setAction(null)
      return
    }
    setReport({ comp: sel, action, severity: sim.severity, tripped: sim.tripped, t: sim.t })
    setPhase('result')
  }

  const result = useMemo(() => {
    if (!report) return null
    const f = FAULTS[sim.fault]
    const notes: string[] = []
    let score = 0
    const rightComp = report.comp === f.comp
    if (rightComp) score += report.tripped ? 22 : 45
    else notes.push(`Wrong component. It was the ${COMPONENTS.find((c) => c.id === f.comp)!.label.toLowerCase()}`)
    const late = report.severity >= 0.6 || report.tripped
    const best = late ? f.lateBest : f.best
    if (report.tripped) notes.push('Conveyor tripped before you acted')
    else if (report.action === best) score += 35
    else if (!late && f.ok.includes(report.action)) {
      score += 20
      notes.push(`${ACTIONS.find((a) => a.id === report.action)!.label} works, but ${ACTIONS.find((a) => a.id === best)!.label.toLowerCase()} costs less production at this stage`)
    } else notes.push(`At this stage the right call was: ${ACTIONS.find((a) => a.id === best)!.label.toLowerCase()}`)
    if (!report.tripped && rightComp) {
      const early = Math.max(0, Math.min(1, 1 - (report.severity - 0.15) / 0.7))
      score += Math.round(20 * early)
      if (early < 0.5) notes.push('Caught late, the trend was visible well before the alarm')
    }
    score = Math.max(0, score - falseAlarms * 10)
    if (falseAlarms) notes.push(`${falseAlarms} false ${falseAlarms === 1 ? 'report' : 'reports'} before the fault started`)
    return { score, passed: score >= MOD.passMark, notes, fault: f, rightComp }
  }, [report, sim.fault, falseAlarms])

  useEffect(() => {
    if (result && report) addAttempt({ module: 'twin', score: result.score, passed: result.passed, seconds: Math.round(report.t), notes: result.notes })
  }, [result, report, addAttempt])

  const start = () => {
    setSim(newSim())
    setSel(null)
    setAction(null)
    setLog([{ t: 0, text: 'Shift handover: CV-02 running normally at design rate.', tone: 'info' }])
    setFalseAlarms(0)
    setReport(null)
    warned.current = new Set()
    setPhase('live')
  }

  return (
    <div className="module">
      <TopBar
        mod={MOD}
        secs={phase === 'brief' ? undefined : sim.t}
        right={
          phase === 'live' && (
            <div className="tw-speed" role="group" aria-label="Simulation speed">
              {[1, 4, 10].map((s) => (
                <button key={s} aria-pressed={speed === s} onClick={() => setSpeed(s)}>{s}×</button>
              ))}
            </div>
          )
        }
      />
      <div className="module-body wide">
        <div className="viewport">
          <Stage camera={{ position: [21, 9.5, 18], fov: 40 }} bloom={0.3}>
            <PitSite plant />
            <group>
              <Conveyor sim={sim} heat={heat} selected={sel} onPick={(c) => phase === 'live' && setSel(c)} running={phase !== 'brief'} />
            </group>
            <CameraControls ref={cc} makeDefault minDistance={3} maxDistance={50} maxPolarAngle={Math.PI / 2 - 0.05} smoothTime={0.6} />
          </Stage>
          <SceneLoading />
          {phase === 'live' && (
            <div className="tw-tools">
              <button className={`tw-toggle${heat ? ' on' : ''}`} onClick={() => setHeat((h) => !h)} aria-pressed={heat}>
                <span className="tw-swatch" /> Stress view
              </button>
              {sel && <button className="tw-toggle" onClick={() => setSel(null)}>Whole conveyor</button>}
            </div>
          )}
          {sim.tripped && phase === 'live' && (
            <motion.div className="tw-tripped" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>CV-02 tripped</motion.div>
          )}
        </div>
        <Panel wide>
          <AnimatePresence mode="wait">
            {phase === 'brief' && (
              <Step k="brief">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">Plant control, conveyor CV-02</span>
                    <h2>Catch the fault before it stops the plant</h2>
                    <p>This is a live model of the main ore conveyor. Every reading comes from a simulated sensor on the real part it belongs to. One fault will start to develop. You will not be told which.</p>
                    <div className="callout">
                      <strong>What good looks like</strong>
                      Spot the trend early, name the right component, and pick the action that protects people and costs the least production.
                    </div>
                    <p className="hint">Use 4× or 10× to move time along. Pass mark {MOD.passMark}.</p>
                  </div>
                </div>
                <div className="panel-foot">
                  <StartButton onClick={start}>Take over the shift</StartButton>
                </div>
              </Step>
            )}
            {phase === 'live' && (
              <Step k="live">
                <div className="panel-scroll tw-live">
                  <div className="tw-grid">
                    {SENSORS.map((d) => (
                      <SensorCard key={d.id} id={d.id} sim={sim} active={sel === d.comp} onClick={() => setSel(d.comp)} />
                    ))}
                  </div>
                  <section className="tw-report">
                    <h3>Report</h3>
                    <label className="tw-field">
                      <span>Component</span>
                      <select value={sel ?? ''} onChange={(e) => setSel((e.target.value || null) as ComponentId | null)}>
                        <option value="">Pick on the model or here</option>
                        {COMPONENTS.map((c) => (
                          <option key={c.id} value={c.id}>{c.label}</option>
                        ))}
                      </select>
                    </label>
                    <div className="tw-actions">
                      {ACTIONS.map((a) => (
                        <button key={a.id} aria-pressed={action === a.id} onClick={() => setAction(a.id)}>
                          <b>{a.label}</b>
                          <span>{a.detail}</span>
                        </button>
                      ))}
                    </div>
                  </section>
                  <section className="tw-log">
                    <h3>Events</h3>
                    <ol>
                      <AnimatePresence initial={false}>
                        {log.slice(0, 8).map((l) => (
                          <motion.li key={`${l.t}-${l.text}`} className={l.tone} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                            <time>{fmtTime(l.t)}</time> {l.text}
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ol>
                  </section>
                </div>
                <div className="panel-foot">
                  <button className="btn btn-dark" disabled={!sel || !action} onClick={submit}>
                    {!sel ? 'Pick a component' : !action ? 'Pick an action' : action === 'monitor' ? 'Log it and keep watching' : 'Send the report'}
                  </button>
                </div>
              </Step>
            )}
            {phase === 'result' && result && report && (
              <Step k="result">
                <div className="panel-scroll">
                  <div className="step">
                    <span className="kicker">Report sent at {fmtTime(report.t)}</span>
                    <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
                      <ScoreDial score={result.score} pass={MOD.passMark} passed={result.passed} />
                      <div>
                        <h3 style={{ fontSize: 26 }}>{result.fault.name}</h3>
                        <p style={{ margin: '4px 0 0' }}>{result.fault.story}</p>
                      </div>
                    </div>
                    <div className="tw-sev">
                      <span>How far it had developed when you called it</span>
                      <div className="meter"><motion.div initial={{ width: 0 }} animate={{ width: `${Math.round(report.severity * 100)}%` }} transition={{ duration: 0.9 }} style={{ background: report.severity > 0.6 ? 'var(--stop)' : report.severity > 0.35 ? 'var(--warn)' : 'var(--go)' }} /></div>
                    </div>
                    {result.notes.length ? (
                      <ul className="results">
                        {result.notes.map((n) => (
                          <li key={n}><span className="mark" style={{ background: 'var(--stop)' }}>!</span><p style={{ margin: 0 }}>{n}</p></li>
                        ))}
                      </ul>
                    ) : (
                      <p>Early call, right part, right action. That is a planned repair instead of a breakdown.</p>
                    )}
                  </div>
                </div>
                <div className="panel-foot">
                  <button className="btn btn-ghost" onClick={() => nav('/')}>All modules</button>
                  <button className="btn btn-primary" onClick={start}>New shift</button>
                </div>
              </Step>
            )}
          </AnimatePresence>
        </Panel>
      </div>
    </div>
  )
}

function SensorCard({ id, sim, active, onClick }: { id: (typeof SENSORS)[number]['id']; sim: SimState; active: boolean; onClick: () => void }) {
  const d = SENSORS.find((s) => s.id === id)!
  const v = sim.values[id]
  const lv = level(d, v)
  const h = sim.hist[id]
  const W = 150
  const H = 34
  const y = (x: number) => H - ((x - d.min) / (d.max - d.min)) * H
  const path = h.map((x, i) => `${i ? 'L' : 'M'}${((i / (h.length - 1)) * W).toFixed(1)},${y(x).toFixed(1)}`).join(' ')
  return (
    <button className={`tw-card ${lv}${active ? ' active' : ''}`} onClick={onClick}>
      <span className="tw-card-label">{d.label}</span>
      <strong>
        {v.toFixed(d.digits)}
        <em>{d.unit}</em>
      </strong>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
        <line x1="0" x2={W} y1={y(d.warn)} y2={y(d.warn)} className="warnline" />
        <path d={path} />
      </svg>
    </button>
  )
}
