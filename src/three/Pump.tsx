import * as THREE from 'three'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { paintMaps, steelMaps, rubberMaps } from './textures'

// horizontal centrifugal slurry pump. shaft along x, suction faces +x

export type PartId = 'bolts' | 'cover' | 'throatbush' | 'impeller' | 'liner' | 'framePlate' | 'gland' | 'sleeve' | 'bearing' | 'shaft'

export type PartInfo = { id: PartId; name: string; job: string; wear: string; offset: [number, number, number] }

// teardown order, rebuild is the reverse
export const PARTS: PartInfo[] = [
  { id: 'bolts', name: 'Casing bolts', job: 'Clamp the two casing halves together around the liners.', wear: 'Check threads and nuts. Replace any that are necked or corroded.', offset: [2.6, 0.9, 0] },
  { id: 'cover', name: 'Cover plate', job: 'Front half of the casing. Carries the suction branch and takes the pressure.', wear: 'Look for cracking around the bolt holes and the suction flange.', offset: [2.0, 0, 0] },
  { id: 'throatbush', name: 'Throatbush', job: 'Wear part at the suction eye. Keeps the gap to the impeller tight so slurry goes out, not round.', wear: 'Fastest wearing part. A worn throatbush means lost head and more recirculation.', offset: [1.25, -0.55, 0] },
  { id: 'impeller', name: 'Impeller', job: 'The only moving wetted part. Vanes throw slurry outward into the volute.', wear: 'Measure vane tip and shroud thickness. Uneven wear points to cavitation or a bad suction.', offset: [0.7, 0.9, 0] },
  { id: 'liner', name: 'Frame plate liner', job: 'Replaceable rubber liner protecting the back half of the casing.', wear: 'Check for tears, swelling or separation from the plate.', offset: [-0.45, 1.0, 0] },
  { id: 'framePlate', name: 'Frame plate', job: 'Back half of the casing, bolted to the bearing pedestal. Carries the discharge.', wear: 'Rarely replaced. Inspect the spigot face and discharge flange.', offset: [-0.9, 0, 0] },
  { id: 'gland', name: 'Gland seal', job: 'Packing held by the gland stops slurry leaking along the shaft. Fed with clean gland water.', wear: 'A little drip is right. Scored packing or no gland water flow means trouble.', offset: [-1.2, 0.7, 0] },
  { id: 'sleeve', name: 'Shaft sleeve', job: 'Sacrificial sleeve under the packing so the shaft itself never wears.', wear: 'Grooving under the packing area. Replace with every repack if scored.', offset: [-1.5, -0.6, 0] },
  { id: 'bearing', name: 'Bearing assembly', job: 'Holds the shaft true. Takes the radial and thrust loads from the impeller.', wear: 'Listen and feel for roughness. Check grease and temperature records.', offset: [-2.0, 0.5, 0] },
  { id: 'shaft', name: 'Shaft', job: 'Transmits drive from the motor to the impeller thread.', wear: 'Check run-out and the impeller thread.', offset: [-2.9, -0.2, 0] },
]

type Props = {
  explode: number // 0..1 for explore mode
  removed: Set<PartId> // strip-down mode, removed parts go fully out
  running: boolean
  cutaway: boolean
  selected: PartId | null
  hover: PartId | null
  onPick: (p: PartId) => void
  onHover: (p: PartId | null) => void
}

export function Pump(props: Props) {
  const { explode, removed, running, cutaway } = props
  const clip = useMemo(() => [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)], [])
  const mats = useMemo(() => {
    const casing = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#2c5d87', 0.45, 31), metalness: 1, roughness: 1, side: THREE.DoubleSide })
    const chrome = new THREE.MeshStandardMaterial({ ...steelMaps(1), color: '#6d7174', metalness: 1, roughness: 0.55 })
    const steel = new THREE.MeshStandardMaterial({ ...steelMaps(1), metalness: 1, roughness: 0.8 })
    const rubber = new THREE.MeshStandardMaterial({ ...rubberMaps(1), roughness: 0.95, side: THREE.DoubleSide })
    const base = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#3a3d40', 0.7, 33), metalness: 1, roughness: 1 })
    const brass = new THREE.MeshStandardMaterial({ color: '#b08a3c', metalness: 1, roughness: 0.4 })
    const bolt = new THREE.MeshStandardMaterial({ color: '#9a9c9a', metalness: 1, roughness: 0.35 })
    return { casing, chrome, steel, rubber, base, brass, bolt }
  }, [])

  useEffect(() => {
    for (const m of [mats.casing, mats.rubber]) {
      m.clippingPlanes = cutaway ? clip : []
      m.needsUpdate = true
    }
  }, [cutaway, clip, mats])

  return (
    <group>
      {/* base and pedestal, never move */}
      <mesh position={[-1.4, -1.25, 0]} material={mats.base} castShadow receiveShadow>
        <boxGeometry args={[3.6, 0.16, 1.5]} />
      </mesh>
      <mesh position={[-1.6, -0.82, 0]} material={mats.base} castShadow>
        <boxGeometry args={[1.5, 0.7, 0.7]} />
      </mesh>

      <Part id="bolts" {...props}>
        {Array.from({ length: 8 }).map((_, i) => {
          const a = (i / 8) * Math.PI * 2 + 0.2
          return (
            <group key={i} position={[0, Math.sin(a) * 1.13, Math.cos(a) * 1.13]}>
              <mesh rotation={[0, 0, Math.PI / 2]} material={mats.bolt}>
                <cylinderGeometry args={[0.035, 0.035, 0.9, 8]} />
              </mesh>
              {[-0.45, 0.45].map((x) => (
                <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.bolt}>
                  <cylinderGeometry args={[0.06, 0.06, 0.07, 6]} />
                </mesh>
              ))}
            </group>
          )
        })}
      </Part>

      <Part id="cover" {...props}>
        <CasingHalf side={1} mat={mats.casing} />
        {/* suction branch */}
        <mesh position={[0.72, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.casing} castShadow>
          <cylinderGeometry args={[0.34, 0.38, 0.6, 32, 1, true]} />
        </mesh>
        <mesh position={[1.02, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.casing}>
          <cylinderGeometry args={[0.56, 0.56, 0.08, 32]} />
        </mesh>
      </Part>

      <Part id="throatbush" {...props}>
        <mesh position={[0.28, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.chrome}>
          <cylinderGeometry args={[0.6, 0.6, 0.12, 40, 1, true]} />
        </mesh>
        <mesh position={[0.28, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.chrome}>
          <ringGeometry args={[0.32, 0.6, 40]} />
        </mesh>
        <mesh position={[0.4, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.chrome}>
          <cylinderGeometry args={[0.34, 0.34, 0.2, 32, 1, true]} />
        </mesh>
      </Part>

      <Part id="impeller" {...props}>
        <Impeller mat={mats.chrome} running={running} />
      </Part>

      <Part id="liner" {...props}>
        <mesh position={[-0.16, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={mats.rubber}>
          <ringGeometry args={[0.14, 0.92, 48]} />
        </mesh>
        <mesh position={[-0.12, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.rubber}>
          <cylinderGeometry args={[0.92, 0.92, 0.08, 48, 1, true]} />
        </mesh>
      </Part>

      <Part id="framePlate" {...props}>
        <CasingHalf side={-1} mat={mats.casing} />
        {/* discharge branch, up */}
        <mesh position={[0, 1.2, -0.42]} material={mats.casing} castShadow>
          <cylinderGeometry args={[0.28, 0.32, 0.8, 28, 1, true]} />
        </mesh>
        <mesh position={[0, 1.62, -0.42]} material={mats.casing}>
          <cylinderGeometry args={[0.46, 0.46, 0.08, 28]} />
        </mesh>
      </Part>

      <Part id="gland" {...props}>
        <mesh position={[-0.55, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.casing} castShadow>
          <cylinderGeometry args={[0.26, 0.3, 0.32, 28]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} position={[-0.52, s * 0.3, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.brass}>
            <cylinderGeometry args={[0.03, 0.03, 0.4, 8]} />
          </mesh>
        ))}
        {/* gland water line */}
        <mesh position={[-0.55, 0.42, 0]} material={mats.brass}>
          <cylinderGeometry args={[0.025, 0.025, 0.3, 8]} />
        </mesh>
      </Part>

      <Part id="sleeve" {...props}>
        <mesh position={[-0.5, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.steel}>
          <cylinderGeometry args={[0.13, 0.13, 0.6, 24]} />
        </mesh>
      </Part>

      <Part id="bearing" {...props}>
        <mesh position={[-1.6, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.casing} castShadow>
          <cylinderGeometry args={[0.34, 0.34, 1.3, 32]} />
        </mesh>
        {[-2.28, -0.92].map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mats.base}>
            <cylinderGeometry args={[0.4, 0.4, 0.1, 32]} />
          </mesh>
        ))}
        {/* grease nipples */}
        {[-2.1, -1.1].map((x) => (
          <mesh key={x} position={[x, 0.38, 0]} material={mats.brass}>
            <cylinderGeometry args={[0.025, 0.035, 0.1, 8]} />
          </mesh>
        ))}
      </Part>

      <Part id="shaft" {...props}>
        <Shaft mat={mats.steel} running={running} />
      </Part>

      {running && removed.size === 0 && explode < 0.05 && <Flow cutaway={cutaway} />}
    </group>
  )
}

// wraps a part: handles explode offset, removal and picking
function Part({ id, children, explode, removed, selected, hover, onPick, onHover }: Props & { id: PartId; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null)
  const info = PARTS.find((p) => p.id === id)!
  const isRemoved = removed.has(id)
  const glow = useRef(0)
  const meshes = useRef<THREE.Mesh[]>([])
  const originals = useRef<Map<THREE.Mesh, THREE.Material>>(new Map())

  useLayoutEffect(() => {
    // give each part its own material copies so hover glow does not leak
    const list: THREE.Mesh[] = []
    g.current?.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        if (!originals.current.has(m)) {
          const mat = (m.material as THREE.MeshStandardMaterial).clone()
          originals.current.set(m, m.material as THREE.Material)
          m.material = mat
        }
        list.push(m)
      }
    })
    meshes.current = list
  }, [])

  useFrame(({ clock }, dt) => {
    if (!g.current) return
    const k = isRemoved ? 1.9 : explode
    const [ox, oy, oz] = info.offset
    const tx = ox * k
    const ty = oy * k * (isRemoved ? 1.2 : 1)
    const tz = oz * k + (isRemoved ? 1.6 : 0)
    g.current.position.x = THREE.MathUtils.damp(g.current.position.x, tx, 5, dt)
    g.current.position.y = THREE.MathUtils.damp(g.current.position.y, ty, 5, dt)
    g.current.position.z = THREE.MathUtils.damp(g.current.position.z, tz, 5, dt)
    const target = selected === id ? 0.35 + Math.sin(clock.elapsedTime * 4) * 0.12 : hover === id ? 0.22 : 0
    glow.current = THREE.MathUtils.damp(glow.current, target, 10, dt)
    for (const m of meshes.current) {
      const mat = m.material as THREE.MeshStandardMaterial
      const orig = originals.current.get(m) as THREE.MeshStandardMaterial
      if (mat.clippingPlanes !== orig.clippingPlanes) {
        mat.clippingPlanes = orig.clippingPlanes
        mat.needsUpdate = true
      }
      mat.emissive?.set('#f2b705')
      mat.emissiveIntensity = glow.current
      const fade = isRemoved ? 0.35 : 1
      mat.transparent = fade < 1 || orig.transparent
      mat.opacity = THREE.MathUtils.damp(mat.opacity, fade, 6, dt)
    }
  })

  return (
    <group
      ref={g}
      onClick={(e) => {
        e.stopPropagation()
        onPick(id)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        onHover(id)
      }}
      onPointerOut={() => onHover(null)}
    >
      {children}
    </group>
  )
}

function CasingHalf({ side, mat }: { side: 1 | -1; mat: THREE.Material }) {
  // half of a volute: a dished plate with a rolled rim that grows round the spiral
  const geo = useMemo(() => {
    const pts: THREE.Vector2[] = []
    const inner = side === 1 ? 0.36 : 0.16
    pts.push(new THREE.Vector2(inner, 0.02 * side))
    pts.push(new THREE.Vector2(0.7, 0.06 * side))
    pts.push(new THREE.Vector2(0.95, 0.16 * side))
    pts.push(new THREE.Vector2(1.12, 0.3 * side))
    pts.push(new THREE.Vector2(1.2, 0.18 * side))
    pts.push(new THREE.Vector2(1.22, 0.0))
    return new THREE.LatheGeometry(pts, 64)
  }, [side])
  return (
    <group>
      <mesh geometry={geo} rotation={[0, 0, -Math.PI / 2]} material={mat} castShadow receiveShadow />
      {/* bolt flange ring */}
      <mesh rotation={[0, Math.PI / 2, 0]} position={[0.01 * side, 0, 0]} material={mat}>
        <ringGeometry args={[1.05, 1.24, 64]} />
      </mesh>
      {/* ribs */}
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh key={i} position={[0.12 * side, Math.sin((i / 6) * Math.PI * 2) * 0.72, Math.cos((i / 6) * Math.PI * 2) * 0.72]} rotation={[(i / 6) * Math.PI * 2, 0, 0]} material={mat}>
          <boxGeometry args={[0.18, 0.5, 0.05]} />
        </mesh>
      ))}
    </group>
  )
}

function Impeller({ mat, running }: { mat: THREE.Material; running: boolean }) {
  const g = useRef<THREE.Group>(null)
  const spin = useRef(0)
  useFrame((_, dt) => {
    spin.current = THREE.MathUtils.damp(spin.current, running ? 9 : 0, 1.5, dt)
    if (g.current) g.current.rotation.x += spin.current * dt
  })
  const vanes = useMemo(() => {
    const out: { p: [number, number, number]; r: number }[] = []
    for (let v = 0; v < 5; v++) {
      for (let s = 0; s < 5; s++) {
        const t = s / 4
        const r = 0.22 + t * 0.4
        const a = (v / 5) * Math.PI * 2 + t * 0.9
        out.push({ p: [0, Math.sin(a) * r, Math.cos(a) * r], r: -a - 0.5 })
      }
    }
    return out
  }, [])
  return (
    <group ref={g}>
      {/* back shroud */}
      <mesh position={[-0.09, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mat} castShadow>
        <cylinderGeometry args={[0.66, 0.66, 0.04, 48]} />
      </mesh>
      {/* front shroud with eye */}
      <mesh position={[0.09, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={mat}>
        <ringGeometry args={[0.27, 0.66, 48]} />
      </mesh>
      {vanes.map((v, i) => (
        <mesh key={i} position={v.p} rotation={[v.r, 0, 0]} material={mat}>
          <boxGeometry args={[0.17, 0.04, 0.12]} />
        </mesh>
      ))}
      {/* hub */}
      <mesh rotation={[0, 0, Math.PI / 2]} material={mat}>
        <cylinderGeometry args={[0.13, 0.17, 0.2, 24]} />
      </mesh>
      {/* expelling vanes on the back */}
      {Array.from({ length: 8 }).map((_, i) => (
        <mesh key={`e${i}`} position={[-0.13, Math.sin((i / 8) * Math.PI * 2) * 0.45, Math.cos((i / 8) * Math.PI * 2) * 0.45]} rotation={[-(i / 8) * Math.PI * 2, 0, 0]} material={mat}>
          <boxGeometry args={[0.04, 0.03, 0.4]} />
        </mesh>
      ))}
    </group>
  )
}

function Shaft({ mat, running }: { mat: THREE.Material; running: boolean }) {
  const g = useRef<THREE.Group>(null)
  const spin = useRef(0)
  useFrame((_, dt) => {
    spin.current = THREE.MathUtils.damp(spin.current, running ? 9 : 0, 1.5, dt)
    if (g.current) g.current.rotation.x += spin.current * dt
  })
  return (
    <group ref={g}>
      <mesh position={[-1.5, 0, 0]} rotation={[0, 0, Math.PI / 2]} material={mat} castShadow>
        <cylinderGeometry args={[0.09, 0.09, 3.2, 20]} />
      </mesh>
      {/* drive key on the coupling end */}
      <mesh position={[-2.85, 0.09, 0]} material={mat}>
        <boxGeometry args={[0.3, 0.04, 0.05]} />
      </mesh>
    </group>
  )
}

// slurry path: in through the suction, out round the volute and up the discharge
function Flow({ cutaway }: { cutaway: boolean }) {
  const N = 320
  const ref = useRef<THREE.InstancedMesh>(null)
  const seeds = useMemo(() => Array.from({ length: N }).map((_, i) => ({ o: i / N, j: Math.random(), r: Math.random() })), [])
  const d = useMemo(() => new THREE.Object3D(), [])
  const [time] = useState({ t: 0 })
  useFrame((_, dt) => {
    if (!ref.current) return
    time.t += dt * 0.28
    for (let i = 0; i < N; i++) {
      const s = seeds[i]
      const u = (s.o + time.t) % 1
      let x = 0, y = 0, z = 0
      if (u < 0.3) {
        const k = u / 0.3
        const rr = s.r * 0.25
        x = 1.6 - k * 1.55
        y = Math.sin(s.j * 6.28) * rr
        z = Math.cos(s.j * 6.28) * rr
      } else if (u < 0.72) {
        const k = (u - 0.3) / 0.42
        const a = s.j * 6.28 + k * 4.2
        const rr = 0.2 + k * 0.78
        x = (s.r - 0.5) * 0.12
        y = Math.sin(a) * rr
        z = Math.cos(a) * rr
      } else {
        const k = (u - 0.72) / 0.28
        x = (s.r - 0.5) * 0.2
        y = 0.95 + k * 1.0
        z = -0.42 + (s.j - 0.5) * 0.3
      }
      d.position.set(x, y, z)
      // hide the half we cannot see into unless cut away
      const hidden = !cutaway && u > 0.05 && u < 0.72
      d.scale.setScalar(hidden ? 0.0001 : 0.016 + s.r * 0.012)
      d.updateMatrix()
      ref.current.setMatrixAt(i, d.matrix)
    }
    ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshStandardMaterial color="#d9b27a" emissive="#b07a2f" emissiveIntensity={0.6} roughness={0.4} />
    </instancedMesh>
  )
}
