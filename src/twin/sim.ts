// conveyor plant model. each sensor has a healthy baseline with noise,
// one fault per run develops over time and pushes some of them out

export type SensorId = 'motorCurrent' | 'motorTemp' | 'gearboxVib' | 'bearingTemp' | 'beltSpeed' | 'throughput' | 'beltOffset'
export type ComponentId = 'motor' | 'gearbox' | 'headPulley' | 'belt' | 'feed'
export type FaultId = 'bearing' | 'gearboxOil' | 'misalign' | 'overload'

export type SensorDef = {
  id: SensorId
  label: string
  unit: string
  comp: ComponentId
  base: number
  noise: number
  warn: number
  trip: number
  min: number
  max: number
  dir: 1 | -1 // which way is bad
  digits: number
}

export const SENSORS: SensorDef[] = [
  { id: 'motorCurrent', label: 'Motor current', unit: 'A', comp: 'motor', base: 182, noise: 3, warn: 215, trip: 240, min: 120, max: 260, dir: 1, digits: 0 },
  { id: 'motorTemp', label: 'Motor winding temp', unit: '°C', comp: 'motor', base: 74, noise: 0.4, warn: 105, trip: 130, min: 40, max: 140, dir: 1, digits: 0 },
  { id: 'gearboxVib', label: 'Gearbox vibration', unit: 'mm/s', comp: 'gearbox', base: 2.2, noise: 0.15, warn: 4.5, trip: 7.1, min: 0, max: 9, dir: 1, digits: 1 },
  { id: 'bearingTemp', label: 'Head pulley bearing', unit: '°C', comp: 'headPulley', base: 56, noise: 0.35, warn: 80, trip: 95, min: 30, max: 110, dir: 1, digits: 0 },
  { id: 'beltSpeed', label: 'Belt speed', unit: 'm/s', comp: 'belt', base: 3.2, noise: 0.02, warn: 2.95, trip: 2.7, min: 2.4, max: 3.6, dir: -1, digits: 2 },
  { id: 'throughput', label: 'Throughput', unit: 't/h', comp: 'feed', base: 1850, noise: 40, warn: 2250, trip: 2500, min: 1000, max: 2700, dir: 1, digits: 0 },
  { id: 'beltOffset', label: 'Belt tracking', unit: 'mm', comp: 'belt', base: 3, noise: 1.2, warn: 35, trip: 60, min: -10, max: 80, dir: 1, digits: 0 },
]

export const COMPONENTS: { id: ComponentId; label: string }[] = [
  { id: 'motor', label: 'Drive motor' },
  { id: 'gearbox', label: 'Gearbox' },
  { id: 'headPulley', label: 'Head pulley and bearings' },
  { id: 'belt', label: 'Belt and idlers' },
  { id: 'feed', label: 'Feed chute and loading' },
]

export type ActionId = 'monitor' | 'reduceFeed' | 'workOrder' | 'stopIsolate'
export const ACTIONS: { id: ActionId; label: string; detail: string }[] = [
  { id: 'monitor', label: 'Keep running, watch it', detail: 'No action yet, check again next round' },
  { id: 'reduceFeed', label: 'Cut the feed rate', detail: 'Ask the control room to bring feed down' },
  { id: 'workOrder', label: 'Raise a work order', detail: 'Fix it at the next planned shutdown' },
  { id: 'stopIsolate', label: 'Stop and isolate now', detail: 'Controlled stop, lock out, call maintenance' },
]

export const FAULTS: Record<FaultId, { comp: ComponentId; name: string; story: string; best: ActionId; ok: ActionId[]; lateBest: ActionId }> = {
  bearing: {
    comp: 'headPulley',
    name: 'Head pulley bearing failing',
    story: 'Bearing temperature climbs steadily with a small rise in pulley vibration. Left alone it seizes and can start a fire on the belt.',
    best: 'workOrder',
    ok: ['stopIsolate'],
    lateBest: 'stopIsolate',
  },
  gearboxOil: {
    comp: 'gearbox',
    name: 'Gearbox losing oil',
    story: 'Vibration on the gearbox rises while the motor works a little harder. Gears are running short of oil.',
    best: 'workOrder',
    ok: ['stopIsolate'],
    lateBest: 'stopIsolate',
  },
  misalign: {
    comp: 'belt',
    name: 'Belt tracking off',
    story: 'The belt walks toward one side. Edge damage and spillage under the conveyor follow, then the drift switch trips it.',
    best: 'workOrder',
    ok: ['stopIsolate'],
    lateBest: 'stopIsolate',
  },
  overload: {
    comp: 'feed',
    name: 'Belt overloaded from the feeder',
    story: 'Throughput and motor current rise together and belt speed sags. Too much ore is being fed on.',
    best: 'reduceFeed',
    ok: [],
    lateBest: 'reduceFeed',
  },
}

export type SimState = {
  t: number
  fault: FaultId
  onset: number
  severity: number // 0..1, 1 = trips
  tripped: boolean
  values: Record<SensorId, number>
  hist: Record<SensorId, number[]>
}

const HIST = 90

export function newSim(): SimState {
  const faults = Object.keys(FAULTS) as FaultId[]
  const values = {} as Record<SensorId, number>
  const hist = {} as Record<SensorId, number[]>
  for (const s of SENSORS) {
    values[s.id] = s.base
    hist[s.id] = Array(HIST).fill(s.base)
  }
  return { t: 0, fault: faults[Math.floor(Math.random() * faults.length)], onset: 12 + Math.random() * 20, severity: 0, tripped: false, values, hist }
}

const g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5

// how far each sensor is pushed toward its trip value by the fault
function influence(f: FaultId): Partial<Record<SensorId, number>> {
  switch (f) {
    case 'bearing':
      return { bearingTemp: 1.05, gearboxVib: 0.25, motorCurrent: 0.15 }
    case 'gearboxOil':
      return { gearboxVib: 1.05, motorTemp: 0.45, motorCurrent: 0.35 }
    case 'misalign':
      return { beltOffset: 1.05, motorCurrent: 0.12 }
    case 'overload':
      return { throughput: 1.05, motorCurrent: 0.95, beltSpeed: 0.9, motorTemp: 0.5 }
  }
}

// dt in sim seconds. full development takes about 110 s after onset
export function step(s: SimState, dt: number): SimState {
  if (s.tripped) return s
  const t = s.t + dt
  const severity = t < s.onset ? 0 : Math.min(1, Math.pow((t - s.onset) / 110, 1.35))
  const inf = influence(s.fault)
  const values = { ...s.values }
  const hist = { ...s.hist }
  for (const d of SENSORS) {
    const k = inf[d.id] ?? 0
    const target = d.base + (d.trip - d.base) * k * severity
    // first order lag so temperatures move like temperatures
    const lag = d.id.includes('Temp') ? 0.08 : 0.4
    const v = values[d.id] + (target - values[d.id]) * Math.min(1, lag * dt * 4) + g() * d.noise * Math.min(1, dt * 2)
    values[d.id] = v
    hist[d.id] = [...hist[d.id].slice(1), v]
  }
  const tripped = SENSORS.some((d) => (d.dir === 1 ? values[d.id] >= d.trip : values[d.id] <= d.trip))
  return { ...s, t, severity, values, hist, tripped }
}

export function level(d: SensorDef, v: number): 'ok' | 'warn' | 'trip' {
  const over = (lim: number) => (d.dir === 1 ? v >= lim : v <= lim)
  if (over(d.trip)) return 'trip'
  if (over(d.warn)) return 'warn'
  return 'ok'
}

export function heatOf(comp: ComponentId, s: SimState) {
  // 0..1 stress per component for the heat view
  let m = 0
  for (const d of SENSORS) {
    if (d.comp !== comp) continue
    const v = s.values[d.id]
    const n = d.dir === 1 ? (v - d.base) / (d.trip - d.base) : (d.base - v) / (d.base - d.trip)
    m = Math.max(m, n)
  }
  return Math.max(0, Math.min(1, m))
}
