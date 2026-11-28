import * as THREE from 'three'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { paintMaps, rubberMaps, rockMaps, steelMaps, concreteMaps } from './textures'
import type { ComponentId, SimState } from '../twin/sim'
import { heatOf, SENSORS, level } from '../twin/sim'

// inclined belt conveyor, tail at -x, head + drive at +x
const L = 28
const RISE = 4.2
const ANGLE = Math.atan2(RISE, L)
const TAIL = new THREE.Vector3(-14, 1.3, 0)

export const COMP_FOCUS: Record<ComponentId, { pos: [number, number, number]; cam: [number, number, number] }> = {
  motor: { pos: [14.2, 5.0, 2.6], cam: [19, 7.5, 9] },
  gearbox: { pos: [14.2, 5.2, 1.5], cam: [18.5, 7.4, 7.8] },
  headPulley: { pos: [14.2, 5.5, 0], cam: [19.5, 7.2, 5.5] },
  belt: { pos: [2, 3.6, 0], cam: [6, 7.5, 10] },
  feed: { pos: [-13, 3.2, 0], cam: [-6.5, 6.5, 9] },
}

const HEAT_A = new THREE.Color('#2b6cb0')
const HEAT_B = new THREE.Color('#e0a514')
const HEAT_C = new THREE.Color('#c8372d')
function heatColor(h: number, out: THREE.Color) {
  if (h < 0.5) return out.copy(HEAT_A).lerp(HEAT_B, h * 2)
  return out.copy(HEAT_B).lerp(HEAT_C, (h - 0.5) * 2)
}

type Props = {
  sim: SimState
  heat: boolean
  selected: ComponentId | null
  onPick: (c: ComponentId) => void
  running: boolean
}

export function Conveyor({ sim, heat, selected, onPick, running }: Props) {
  const mats = useMemo(() => {
    const frame = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#3d6f8e', 0.55, 21, 3), metalness: 1, roughness: 1 })
    const yellow = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#e7b416', 0.5, 23), metalness: 1, roughness: 1 })
    const green = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#3f6d4e', 0.4, 25), metalness: 1, roughness: 1 })
    const grey = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#8e9294', 0.5, 27), metalness: 1, roughness: 1 })
    const rm = rubberMaps(1)
    const bmap = rm.map.clone()
    bmap.needsUpdate = true
    bmap.repeat.set(8, 1)
    const belt = new THREE.MeshStandardMaterial({ map: bmap, roughnessMap: rm.roughnessMap, roughness: 0.9 })
    const roller = new THREE.MeshStandardMaterial({ ...steelMaps(1), metalness: 1, roughness: 1 })
    const ore = new THREE.MeshStandardMaterial({ ...rockMaps(1, '#a8896a'), roughness: 1, bumpScale: 3 })
    const concrete = new THREE.MeshStandardMaterial({ ...concreteMaps(2), roughness: 1 })
    return { frame, yellow, green, grey, belt, roller, ore, concrete }
  }, [])

  // per component materials we can tint for the heat view
  const compMats = useMemo(() => {
    const mk = (base: THREE.MeshStandardMaterial) => {
      const m = base.clone()
      m.emissive = new THREE.Color('#000')
      return m
    }
    return { motor: mk(mats.green), gearbox: mk(mats.yellow), headPulley: mk(mats.grey), belt: mk(mats.belt), feed: mk(mats.yellow) } as Record<ComponentId, THREE.MeshStandardMaterial>
  }, [mats])

  const tmp = useMemo(() => new THREE.Color(), [])
  const beltTex = useRef(0)
  const shake = useRef<THREE.Group>(null)
  const beltGroup = useRef<THREE.Group>(null)

  useFrame(({ clock }, dt) => {
    for (const id of Object.keys(compMats) as ComponentId[]) {
      const m = compMats[id]
      const h = heatOf(id, sim)
      if (heat) {
        heatColor(h, tmp)
        m.emissive.copy(tmp)
        m.emissiveIntensity = 1.1
      } else {
        m.emissive.set(id === selected ? '#f2b705' : '#000000')
        m.emissiveIntensity = id === selected ? 0.18 + Math.sin(clock.elapsedTime * 4) * 0.08 : 0
      }
    }
    const speed = running && !sim.tripped ? sim.values.beltSpeed : 0
    beltTex.current += speed * dt
    const map = compMats.belt.map
    if (map) map.offset.x = -beltTex.current / 3.5
    if (shake.current) {
      const v = (sim.values.gearboxVib - 2.2) / 5
      const a = running && !sim.tripped ? Math.max(0, v) * 0.012 : 0
      shake.current.position.set(Math.sin(clock.elapsedTime * 61) * a, Math.sin(clock.elapsedTime * 47) * a, 0)
    }
    if (beltGroup.current) {
      // belt tracking offset, exaggerated x3 so it reads from a distance
      beltGroup.current.position.z = THREE.MathUtils.damp(beltGroup.current.position.z, (sim.values.beltOffset / 1000) * 3, 3, dt)
    }
  })

  const idlerXs = useMemo(() => Array.from({ length: 18 }).map((_, i) => -13 + i * 1.55), [])
  const pick = (c: ComponentId) => (e: { stopPropagation: () => void }) => {
    e.stopPropagation()
    onPick(c)
  }

  return (
    <group>
      {/* inclined part */}
      <group position={TAIL} rotation={[0, 0, ANGLE]}>
        <group position={[L / 2, 0, 0]}>
          {/* stringers */}
          {[-0.85, 0.85].map((z) => (
            <mesh key={z} position={[0, -0.45, z]} material={mats.frame} castShadow receiveShadow>
              <boxGeometry args={[L + 0.6, 0.22, 0.1]} />
            </mesh>
          ))}
          {/* idler sets */}
          {idlerXs.map((x) => (
            <Idler key={x} x={x - L / 2} roller={mats.roller} frame={mats.frame} />
          ))}
          {/* troughed belt, carry side */}
          <group ref={beltGroup} onClick={pick('belt')}>
            <mesh position={[0, 0.06, 0]} material={compMats.belt} receiveShadow castShadow>
              <boxGeometry args={[L, 0.02, 0.56]} />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} position={[0, 0.2, s * 0.5]} rotation={[s * -0.55, 0, 0]} material={compMats.belt} receiveShadow castShadow>
                <boxGeometry args={[L, 0.02, 0.5]} />
              </mesh>
            ))}
            <Ore mat={mats.ore} sim={sim} running={running} />
          </group>
          {/* return belt */}
          <mesh position={[0, -0.7, 0]} material={mats.belt}>
            <boxGeometry args={[L, 0.02, 1.3]} />
          </mesh>
          {/* walkway + handrail */}
          <mesh position={[0, -0.5, 1.6]} material={mats.grey} receiveShadow>
            <boxGeometry args={[L, 0.05, 0.9]} />
          </mesh>
          {Array.from({ length: 10 }).map((_, i) => (
            <mesh key={i} position={[-L / 2 + 0.5 + i * 3, 0.05, 2.02]} material={mats.yellow}>
              <cylinderGeometry args={[0.025, 0.025, 1.1, 8]} />
            </mesh>
          ))}
          <mesh position={[0, 0.58, 2.02]} rotation={[0, 0, Math.PI / 2]} material={mats.yellow}>
            <cylinderGeometry args={[0.025, 0.025, L, 8]} />
          </mesh>
          {/* head pulley */}
          <group position={[L / 2 + 0.2, -0.2, 0]} onClick={pick('headPulley')}>
            <Pulley r={0.45} mat={compMats.headPulley} running={running && !sim.tripped} speed={sim.values.beltSpeed} />
            {[-0.95, 0.95].map((z) => (
              <mesh key={z} position={[0, 0, z]} material={compMats.headPulley} castShadow>
                <boxGeometry args={[0.5, 0.42, 0.28]} />
              </mesh>
            ))}
          </group>
          {/* tail pulley */}
          <group position={[-L / 2 - 0.2, -0.2, 0]}>
            <Pulley r={0.35} mat={mats.grey} running={running && !sim.tripped} speed={sim.values.beltSpeed} />
          </group>
        </group>
      </group>

      {/* drive on the head end, world space */}
      <group position={[14.25, 5.3, 0]}>
        <group ref={shake}>
          <group onClick={pick('gearbox')}>
            <mesh position={[0, -0.1, 1.55]} material={compMats.gearbox} castShadow>
              <boxGeometry args={[1.0, 0.95, 0.8]} />
            </mesh>
            <mesh position={[0, 0.42, 1.55]} material={compMats.gearbox}>
              <boxGeometry args={[0.7, 0.12, 0.6]} />
            </mesh>
          </group>
          <group onClick={pick('motor')}>
            <mesh position={[0, -0.1, 2.75]} rotation={[Math.PI / 2, 0, 0]} material={compMats.motor} castShadow>
              <cylinderGeometry args={[0.38, 0.38, 1.2, 28]} />
            </mesh>
            {/* cooling fins */}
            {Array.from({ length: 9 }).map((_, i) => (
              <mesh key={i} position={[0, -0.1, 2.3 + i * 0.11]} rotation={[Math.PI / 2, 0, 0]} material={compMats.motor}>
                <cylinderGeometry args={[0.42, 0.42, 0.03, 28]} />
              </mesh>
            ))}
            <mesh position={[0, 0.36, 2.75]} material={mats.grey}>
              <boxGeometry args={[0.3, 0.16, 0.36]} />
            </mesh>
          </group>
          {/* coupling guard */}
          <mesh position={[0, -0.1, 2.08]} rotation={[Math.PI / 2, 0, 0]} material={mats.yellow}>
            <cylinderGeometry args={[0.2, 0.2, 0.3, 16]} />
          </mesh>
        </group>
        {/* drive platform */}
        <mesh position={[0, -0.62, 1.7]} material={mats.frame} receiveShadow castShadow>
          <boxGeometry args={[1.8, 0.1, 3.0]} />
        </mesh>
      </group>

      {/* support trestles */}
      {[-10, -4, 2, 8, 13.5].map((x) => {
        const y = TAIL.y + (x - TAIL.x) * Math.tan(ANGLE) - 0.55
        return (
          <group key={x} position={[x, 0, 0]}>
            {[-0.85, 0.85].map((z) => (
              <mesh key={z} position={[0, y / 2, z]} material={mats.frame} castShadow>
                <boxGeometry args={[0.18, y, 0.18]} />
              </mesh>
            ))}
            <mesh position={[0, y * 0.5, 0]} material={mats.frame}>
              <boxGeometry args={[0.1, 0.1, 1.8]} />
            </mesh>
            <mesh position={[0, 0.15, 0]} material={mats.concrete} receiveShadow>
              <boxGeometry args={[0.8, 0.3, 2.3]} />
            </mesh>
          </group>
        )
      })}

      {/* feed chute over the tail */}
      <group position={[-12.6, 3.0, 0]} onClick={pick('feed')}>
        <mesh material={compMats.feed} castShadow>
          <cylinderGeometry args={[0.9, 0.45, 1.3, 4, 1, true]} />
        </mesh>
        <mesh position={[0, 1.3, 0]} material={compMats.feed} castShadow>
          <boxGeometry args={[1.6, 1.3, 1.6]} />
        </mesh>
      </group>

      {/* discharge chute + stockpile */}
      <mesh position={[15.2, 4.3, 0]} rotation={[0, 0, -0.5]} material={mats.yellow} castShadow>
        <boxGeometry args={[0.7, 1.8, 1.0]} />
      </mesh>
      <mesh position={[19.5, 0, 0]} material={mats.ore} receiveShadow castShadow>
        <coneGeometry args={[5.5, 4.2, 40, 6]} />
      </mesh>

      <SensorTags sim={sim} onPick={onPick} />
      {/* spillage under the belt when it is off track */}
      {sim.fault === 'misalign' && sim.severity > 0.25 && <Spill mat={mats.ore} amount={sim.severity} />}
    </group>
  )
}

function Idler({ x, roller, frame }: { x: number; roller: THREE.Material; frame: THREE.Material }) {
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, -0.04, 0]} rotation={[Math.PI / 2, 0, 0]} material={roller}>
        <cylinderGeometry args={[0.07, 0.07, 0.55, 12]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.1, s * 0.52]} rotation={[Math.PI / 2 + s * -0.55, 0, 0]} material={roller}>
          <cylinderGeometry args={[0.07, 0.07, 0.5, 12]} />
        </mesh>
      ))}
      <mesh position={[0, -0.2, 0]} material={frame}>
        <boxGeometry args={[0.08, 0.08, 1.8]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, 0.05, s * 0.85]} material={frame}>
          <boxGeometry args={[0.06, 0.55, 0.06]} />
        </mesh>
      ))}
      {/* return roller */}
      <mesh position={[0, -0.76, 0]} rotation={[Math.PI / 2, 0, 0]} material={roller}>
        <cylinderGeometry args={[0.06, 0.06, 1.4, 10]} />
      </mesh>
    </group>
  )
}

function Pulley({ r, mat, running, speed }: { r: number; mat: THREE.Material; running: boolean; speed: number }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => {
    if (ref.current && running) ref.current.rotation.z -= (speed / r) * dt
  })
  return (
    <group ref={ref}>
      <mesh rotation={[Math.PI / 2, 0, 0]} material={mat} castShadow>
        <cylinderGeometry args={[r, r, 1.4, 32]} />
      </mesh>
      {/* lagging grooves so the spin reads */}
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={i} rotation={[0, 0, (i / 6) * Math.PI]} material={mat}>
          <boxGeometry args={[r * 2.02, 0.04, 1.38]} />
        </mesh>
      ))}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 2.3, 12]} />
        <meshStandardMaterial color="#aaa" metalness={1} roughness={0.3} />
      </mesh>
    </group>
  )
}

function Ore({ mat, sim, running }: { mat: THREE.Material; sim: SimState; running: boolean }) {
  const N = 260
  const ref = useRef<THREE.InstancedMesh>(null)
  const seeds = useMemo(() => Array.from({ length: N }).map((_, i) => ({ x: (i / N) * L, z: Math.sin(i * 12.9898) * 0.28, s: 0.06 + Math.abs(Math.sin(i * 78.233)) * 0.1, r: i * 0.7 })), [])
  const d = useMemo(() => new THREE.Object3D(), [])
  const shift = useRef(0)
  useLayoutEffect(() => {
    if (ref.current) ref.current.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  }, [])
  useFrame((_, dt) => {
    if (!ref.current) return
    if (running && !sim.tripped) shift.current += sim.values.beltSpeed * dt
    const load = sim.values.throughput / 1850
    const visible = Math.min(N, Math.round(N * 0.55 * load))
    for (let i = 0; i < N; i++) {
      const k = seeds[i]
      const x = ((k.x + shift.current) % L) - L / 2
      d.position.set(x, 0.14 + k.s * 0.6 + (Math.abs(k.z) < 0.15 ? 0.04 : 0), k.z)
      d.rotation.set(k.r, k.r * 1.3, 0)
      d.scale.setScalar(i < visible ? k.s * (1.1 + load * 0.35) : 0.0001)
      d.updateMatrix()
      ref.current.setMatrixAt(i, d.matrix)
    }
    ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} material={mat} castShadow>
      <dodecahedronGeometry args={[1, 0]} />
    </instancedMesh>
  )
}

function Spill({ mat, amount }: { mat: THREE.Material; amount: number }) {
  const n = Math.round(30 * amount)
  return (
    <group>
      {Array.from({ length: n }).map((_, i) => {
        const x = -10 + ((i * 37) % 24)
        return (
          <mesh key={i} position={[x, 0.06, 1.1 + Math.sin(i) * 0.3]} rotation={[i, i * 2, 0]} scale={0.08 + (i % 4) * 0.03} material={mat}>
            <dodecahedronGeometry args={[1, 0]} />
          </mesh>
        )
      })}
    </group>
  )
}

// little live readouts pinned to the kit
function SensorTags({ sim, onPick }: { sim: SimState; onPick: (c: ComponentId) => void }) {
  const at: Record<string, [number, number, number]> = {
    motorTemp: [14.6, 5.9, 3.6],
    gearboxVib: [13.2, 6.3, 1.6],
    bearingTemp: [14.6, 7.1, -1.6],
    beltOffset: [0, 4.0, -1.1],
    throughput: [-12.6, 5.2, 0],
  }
  return (
    <>
      {SENSORS.filter((s) => at[s.id]).map((s) => {
        const v = sim.values[s.id]
        const lv = level(s, v)
        return (
          <Html key={s.id} position={at[s.id]} center distanceFactor={26} zIndexRange={[10, 0]}>
            <button className={`tw-tag ${lv}`} onClick={() => onPick(s.comp)}>
              <span>{s.label}</span>
              <strong>
                {v.toFixed(s.digits)}
                <em>{s.unit}</em>
              </strong>
            </button>
          </Html>
        )
      })}
    </>
  )
}
