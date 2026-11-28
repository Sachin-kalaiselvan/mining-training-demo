import { motion } from 'framer-motion'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MODULES, moduleById } from '../modules'
import { bestFor, useProgress, type ModuleId } from '../store/progress'
import { fmtTime } from '../ui/Kit'
import './records.css'

export function Records() {
  const { attempts, trainee, reset } = useProgress()
  const [filter, setFilter] = useState<ModuleId | 'all'>('all')
  const [confirm, setConfirm] = useState(false)
  const rows = useMemo(() => attempts.filter((a) => filter === 'all' || a.module === filter), [attempts, filter])

  return (
    <div className="records">
      <header className="records-head">
        <Link to="/" className="topbar-back">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden><path d="M11 3 5 9l6 6" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
          <span>Modules</span>
        </Link>
        <div>
          <h1>Training records</h1>
          <p>{trainee ? `${trainee}, ` : ''}{attempts.length} attempts on this device</p>
        </div>
      </header>

      <section className="records-cards">
        {MODULES.map((m, i) => {
          const best = bestFor(attempts, m.id)
          const n = attempts.filter((a) => a.module === m.id).length
          return (
            <motion.article key={m.id} className={`rcard${best?.passed ? ' passed' : ''}`} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 + i * 0.07, duration: 0.5 }}>
              <span className="rcard-phase">{m.phase}</span>
              <h2>{m.title}</h2>
              <div className="rcard-bar"><motion.div initial={{ width: 0 }} animate={{ width: `${best?.score ?? 0}%` }} transition={{ delay: 1.3 + i * 0.07, duration: 0.9 }} style={{ background: best?.passed ? 'var(--go)' : 'var(--hivis)' }} /><i style={{ left: `${m.passMark}%` }} /></div>
              <div className="rcard-row">
                <span>{best ? `Best ${best.score}` : 'No attempts yet'}</span>
                <span>{n} {n === 1 ? 'attempt' : 'attempts'}</span>
              </div>
              <Link className="btn btn-dark" to={m.path}>{best ? 'Run again' : 'Start'}</Link>
            </motion.article>
          )
        })}
      </section>

      <section className="records-log">
        <div className="records-log-head">
          <div className="seg" role="tablist">
            {(['all', ...MODULES.map((m) => m.id)] as const).map((id) => (
              <button key={id} role="tab" aria-selected={filter === id} onClick={() => setFilter(id)}>
                {id === 'all' ? 'All' : moduleById(id).title}
              </button>
            ))}
          </div>
          {attempts.length > 0 &&
            (confirm ? (
              <span className="confirm">
                Clear every record on this device?
                <button className="btn btn-stop" onClick={() => { reset(); setConfirm(false) }}>Clear records</button>
                <button className="btn btn-ghost" onClick={() => setConfirm(false)}>Keep</button>
              </span>
            ) : (
              <button className="btn btn-ghost" onClick={() => setConfirm(true)}>Clear records</button>
            ))}
        </div>
        {rows.length === 0 ? (
          <div className="empty">
            <p>No attempts here yet. Records are saved when you finish a module.</p>
            <Link className="btn btn-primary" to="/inspection">Start with the pre-shift inspection</Link>
          </div>
        ) : (
          <table>
            <thead>
              <tr><th>When</th><th>Module</th><th>Score</th><th>Result</th><th>Time</th><th>What to work on</th></tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td>{new Date(a.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                  <td>{moduleById(a.module).title}</td>
                  <td className="num">{a.score}</td>
                  <td><span className={`tag ${a.passed ? 'tag-ok' : 'tag-bad'}`}>{a.passed ? 'Pass' : 'Not yet'}</span></td>
                  <td className="num">{fmtTime(a.seconds)}</td>
                  <td className="notes">{a.notes.length ? a.notes.slice(0, 3).join('; ') + (a.notes.length > 3 ? ` and ${a.notes.length - 3} more` : '') : 'Clean run'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}
