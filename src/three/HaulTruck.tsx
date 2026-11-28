import * as THREE from 'three'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useTruckMats, type TruckMats } from './mats'

// 90 t class rigid haul truck, built from primitives. units are metres,
// +x is the front, +z is the right hand side

export type TruckFault =
  | 'tyreCut'
  | 'rockInDuals'
  | 'missingNut'
  | 'hoistLeak'
  | 'extinguisher'
  | 'handrail'
  | 'headlight'
  | 'mirror'
  | 'coolantLow'
  | 'isolator'

type Props = {
  faults?: Set<TruckFault>
  idle?: boolean
}

const TYRE_R = 1.35
const FRONT_X = 3.3
const REAR_X = -1.9

export function HaulTruck({ faults = new Set(), idle = true }: Props) {
  const m = useTruckMats()
  const root = useRef<THREE.Group>(null)
  const f = (k: TruckFault) => faults.has(k)

  // engine idle shake, very small
  useFrame(({ clock }) => {
    if (!root.current || !idle) return
    const t = clock.elapsedTime
    root.current.position.y = Math.sin(t * 38) * 0.0025 + Math.sin(t * 2.1) * 0.002
  })

  return (
    <group ref={root}>
      <Frame m={m} />
      <DumpBody m={m} />
      <FrontEnd m={m} headlightCracked={f('headlight')} coolantLow={f('coolantLow')} isolatorBroken={f('isolator')} />
      <Deck m={m} handrailBent={f('handrail')} extinguisherBad={f('extinguisher')} mirrorMissing={f('mirror')} />
      <Hoist m={m} side={1} leak={f('hoistLeak')} />
      <Hoist m={m} side={-1} leak={false} />

      {/* front wheels */}
      <Wheel m={m} position={[FRONT_X, TYRE_R, -2.25]} outward={-1} cut={f('tyreCut')} />
      <Wheel m={m} position={[FRONT_X, TYRE_R, 2.25]} outward={1} missingNut={f('missingNut')} />
      {/* rear duals */}
      <Wheel m={m} position={[REAR_X, TYRE_R, -2.75]} outward={-1} />
      <Wheel m={m} position={[REAR_X, TYRE_R, -1.75]} outward={-1} inner />
      <Wheel m={m} position={[REAR_X, TYRE_R, 1.75]} outward={1} inner />
      <Wheel m={m} position={[REAR_X, TYRE_R, 2.75]} outward={1} />
      {f('rockInDuals') && (
        <mesh material={m.rock} position={[REAR_X + 0.55, 0.95, 2.25]} rotation={[0.4, 0.8, 0.2]} castShadow>
          <dodecahedronGeometry args={[0.28, 1]} />
        </mesh>
      )}
      {f('hoistLeak') && <OilPuddle m={m} position={[-0.2, 0.012, 1.3]} />}
    </group>
  )
}

function Box({ size, position, rotation, material }: { size: [number, number, number]; position: [number, number, number]; rotation?: [number, number, number]; material: THREE.Material }) {
  return (
    <mesh position={position} rotation={rotation} material={material} castShadow receiveShadow>
      <boxGeometry args={size} />
    </mesh>
  )
}

function Tube({ from, to, r, material }: { from: [number, number, number]; to: [number, number, number]; r: number; material: THREE.Material }) {
  const { pos, quat, len } = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const d = b.clone().sub(a)
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())
    return { pos: a.add(b).multiplyScalar(0.5), quat: q, len: d.length() }
  }, [from, to])
  return (
    <mesh position={pos} quaternion={quat} material={material} castShadow>
      <cylinderGeometry args={[r, r, len, 12]} />
    </mesh>
  )
}

function Frame({ m }: { m: TruckMats }) {
  return (
    <group>
      <Box size={[9.2, 0.6, 0.32]} position={[0.2, 1.7, -0.75]} material={m.frame} />
      <Box size={[9.2, 0.6, 0.32]} position={[0.2, 1.7, 0.75]} material={m.frame} />
      {[-3.6, -1.9, 0.2, 2.2, 3.9].map((x) => (
        <Box key={x} size={[0.3, 0.4, 1.2]} position={[x, 1.7, 0]} material={m.frame} />
      ))}
      {/* rear axle housing + final drives */}
      <Box size={[0.9, 0.9, 3.0]} position={[REAR_X, TYRE_R, 0]} material={m.dark} />
      <mesh position={[REAR_X, TYRE_R, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.dark} castShadow>
        <cylinderGeometry args={[0.55, 0.55, 1.2, 24]} />
      </mesh>
      {/* front suspension struts */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Tube from={[FRONT_X, 1.5, s * 1.55]} to={[FRONT_X - 0.1, 2.6, s * 1.3]} r={0.17} material={m.dark} />
          <Tube from={[FRONT_X, 1.9, s * 1.55]} to={[FRONT_X - 0.1, 2.5, s * 1.3]} r={0.1} material={m.chrome} />
        </group>
      ))}
      {/* fuel and hydraulic tanks under the deck */}
      <mesh position={[1.4, 1.55, -1.55]} rotation={[0, 0, Math.PI / 2]} material={m.dark} castShadow>
        <cylinderGeometry args={[0.45, 0.45, 2.2, 24]} />
      </mesh>
      <Box size={[1.6, 0.9, 0.7]} position={[1.4, 1.6, 1.5]} material={m.yellow} />
    </group>
  )
}

function DumpBody({ m }: { m: TruckMats }) {
  const sideGeo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(-5.75, 3.45)
    s.lineTo(-5.0, 2.4)
    s.lineTo(2.25, 2.4)
    s.lineTo(2.45, 5.05)
    s.lineTo(1.7, 4.75)
    s.lineTo(-5.75, 4.25)
    s.closePath()
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 })
    return g
  }, [])
  return (
    <group>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh geometry={sideGeo} position={[0, 0, side * 2.85 - 0.07]} material={m.yellowBody} castShadow receiveShadow />
          {/* stiffening ribs */}
          {[-4.4, -2.8, -1.2, 0.4, 1.8].map((x) => (
            <Box key={x} size={[0.14, 1.75, 0.16]} position={[x, 3.4, side * 2.97]} material={m.yellowBody} />
          ))}
          <Box size={[7.8, 0.18, 0.22]} position={[-1.8, 4.45, side * 2.96]} rotation={[0, 0, 0.068]} material={m.yellowBody} />
        </group>
      ))}
      {/* floor, tilted tail */}
      <Box size={[7.3, 0.16, 5.7]} position={[-1.37, 2.42, 0]} material={m.yellowBody} />
      <Box size={[1.3, 0.16, 5.7]} position={[-5.38, 2.92, 0]} rotation={[0, 0, -0.95]} material={m.yellowBody} />
      {/* front wall + canopy over the cab */}
      <Box size={[0.18, 2.75, 5.7]} position={[2.35, 3.75, 0]} rotation={[0, 0, -0.07]} material={m.yellowBody} />
      <Box size={[3.05, 0.2, 6.0]} position={[3.75, 5.35, 0]} rotation={[0, 0, -0.06]} material={m.yellowBody} />
      <Box size={[0.2, 0.42, 6.0]} position={[5.25, 5.2, 0]} material={m.yellowBody} />
      {/* underbody beams */}
      {[-1, 1].map((s) => (
        <Box key={s} size={[7.2, 0.3, 0.3]} position={[-1.4, 2.18, s * 0.75]} material={m.yellowBody} />
      ))}
      {/* body pivot */}
      <mesh position={[-4.4, 2.05, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.steel} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 2.0, 12]} />
      </mesh>
      {/* beacon on canopy */}
      <mesh position={[4.6, 5.62, -2.4]} material={m.amber}>
        <cylinderGeometry args={[0.1, 0.12, 0.22, 16]} />
      </mesh>
      <pointLight position={[4.6, 5.8, -2.4]} color="#ff8a1a" intensity={2.5} distance={6} />
    </group>
  )
}

function FrontEnd({ m, headlightCracked, coolantLow, isolatorBroken }: { m: TruckMats; headlightCracked: boolean; coolantLow: boolean; isolatorBroken: boolean }) {
  return (
    <group>
      {/* bumper */}
      <Box size={[0.45, 0.6, 5.6]} position={[4.75, 1.3, 0]} material={m.yellow} />
      <Box size={[0.05, 0.25, 5.5]} position={[4.99, 1.32, 0]} material={m.hazard} />
      {/* engine hood + radiator */}
      <Box size={[2.3, 1.5, 2.3]} position={[3.65, 2.3, 0]} material={m.yellow} />
      <Box size={[0.2, 1.8, 2.6]} position={[4.75, 2.45, 0]} material={m.dark} />
      {/* grille slats */}
      {Array.from({ length: 11 }).map((_, i) => (
        <Box key={i} size={[0.06, 0.06, 2.4]} position={[4.87, 1.7 + i * 0.15, 0]} material={m.black} />
      ))}
      {/* headlights on the bumper face */}
      {[-1.9, -1.45, 1.45, 1.9].map((z, i) => {
        const cracked = headlightCracked && i === 1
        return (
          <group key={z} position={[5.0, 1.75, z]}>
            <Box size={[0.12, 0.34, 0.36]} position={[0, 0, 0]} material={m.dark} />
            <mesh position={[0.065, 0, 0]} rotation={[0, Math.PI / 2, 0]} material={cracked ? m.lensDead : m.lens}>
              <circleGeometry args={[0.13, 24]} />
            </mesh>
            {cracked && <Cracks />}
          </group>
        )
      })}
      <AimedSpot position={[5.1, 1.8, -1.6]} target={[14, 0, -2]} intensity={headlightCracked ? 15 : 30} />
      <AimedSpot position={[5.1, 1.8, 1.6]} target={[14, 0, 2]} intensity={30} />

      {/* coolant sight glass on the side of the radiator top tank */}
      <group position={[4.62, 3.05, 1.33]}>
        <Box size={[0.24, 0.42, 0.04]} position={[0, 0, -0.02]} material={m.dark} />
        <mesh position={[0, 0, 0.03]} material={m.sightGlass}>
          <cylinderGeometry args={[0.045, 0.045, 0.34, 12]} />
        </mesh>
        <mesh position={[0, coolantLow ? -0.14 : -0.04, 0.03]} material={m.coolant}>
          <cylinderGeometry args={[0.038, 0.038, coolantLow ? 0.05 : 0.25, 12]} />
        </mesh>
        {/* min mark */}
        <Box size={[0.12, 0.012, 0.01]} position={[0, -0.06, 0.08]} material={m.red} />
      </group>

      {/* ground level shutdown + battery isolator box, left bumper end */}
      <group position={[4.7, 1.15, -2.82]}>
        <Box size={[0.5, 0.45, 0.06]} position={[0, 0, -0.03]} material={m.dark} />
        <mesh position={[-0.1, 0.05, -0.09]} rotation={[Math.PI / 2, 0, 0]} material={m.red}>
          <cylinderGeometry args={[0.08, 0.08, 0.08, 16]} />
        </mesh>
        <mesh position={[0.14, 0.05, -0.08]} rotation={[Math.PI / 2, 0, 0]} material={m.red}>
          <cylinderGeometry args={[0.05, 0.05, 0.06, 6]} />
        </mesh>
        {/* yellow guard over the e-stop. broken = hanging off one hinge */}
        <group position={[-0.1, 0.16, -0.1]} rotation={isolatorBroken ? [0.2, 0, 1.9] : [0, 0, 0]}>
          <Box size={[0.24, 0.04, 0.14]} position={[0, -0.0, -0.03]} material={m.yellow} />
        </group>
        {isolatorBroken && <Box size={[0.05, 0.04, 0.04]} position={[0.05, -0.22, -0.12]} rotation={[0.5, 0.3, 0.8]} material={m.yellow} />}
      </group>

      {/* exhaust stacks */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[2.75, 4.05, s * 0.9]} material={m.dark} castShadow>
          <cylinderGeometry args={[0.1, 0.12, 1.1, 14]} />
        </mesh>
      ))}
    </group>
  )
}

function AimedSpot({ position, target, intensity }: { position: [number, number, number]; target: [number, number, number]; intensity: number }) {
  const obj = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(target[0] - position[0], target[1] - position[1], target[2] - position[2])
    return o
  }, [position, target])
  return (
    <group position={position}>
      <primitive object={obj} />
      <spotLight target={obj} angle={0.5} penumbra={0.6} intensity={intensity} distance={30} color="#fff2d6" />
    </group>
  )
}

function Cracks() {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#e8e4d8' }), [])
  const lines = useMemo(
    () =>
      Array.from({ length: 6 }).map((_, i) => ({
        rot: (i / 6) * Math.PI * 2 + Math.sin(i * 7) * 0.4,
        len: 0.07 + ((i * 37) % 5) * 0.012,
      })),
    [],
  )
  return (
    <group position={[0.07, 0.02, 0.03]} rotation={[0, Math.PI / 2, 0]}>
      {lines.map((l, i) => (
        <mesh key={i} rotation={[0, 0, l.rot]} position={[Math.cos(l.rot) * l.len * 0.5, Math.sin(l.rot) * l.len * 0.5, 0.001]} material={mat}>
          <planeGeometry args={[l.len, 0.006]} />
        </mesh>
      ))}
    </group>
  )
}

function Deck({ m, handrailBent, extinguisherBad, mirrorMissing }: { m: TruckMats; handrailBent: boolean; extinguisherBad: boolean; mirrorMissing: boolean }) {
  const railH = 3.0 + 1.05
  return (
    <group>
      {/* walkway deck */}
      <Box size={[2.3, 0.1, 5.8]} position={[3.75, 3.0, 0]} material={m.dark} />
      {/* cab, operator on the left */}
      <group position={[3.6, 3.05, -1.85]}>
        <Box size={[1.9, 0.15, 1.7]} position={[0, 0.07, 0]} material={m.yellow} />
        {/* pillars */}
        {[[-0.9, -0.8], [0.9, -0.8], [-0.9, 0.8], [0.9, 0.8]].map(([x, z]) => (
          <Box key={`${x}${z}`} size={[0.1, 1.9, 0.1]} position={[x, 1.1, z]} material={m.yellow} />
        ))}
        <Box size={[1.95, 0.15, 1.75]} position={[0, 2.08, 0]} material={m.yellow} />
        <Box size={[1.7, 1.7, 1.5]} position={[0, 1.1, 0]} material={m.glass} />
        {/* seat silhouette */}
        <Box size={[0.5, 0.6, 0.5]} position={[-0.2, 0.55, 0]} material={m.black} />
      </group>
      {/* handrails along the front edge */}
      {[-2.5, -1.2, 0.0, 1.2].map((z, i) => {
        const bent = handrailBent && i === 2
        return (
          <group key={z}>
            <Tube from={[4.85, 3.0, z]} to={[4.85, railH, z]} r={0.025} material={m.yellow} />
            {bent ? (
              <Tube from={[4.85, railH, z]} to={[5.35, 3.55, z + 0.95]} r={0.025} material={m.yellow} />
            ) : (
              <Tube from={[4.85, railH, z]} to={[4.85, railH, z + 1.25]} r={0.025} material={m.yellow} />
            )}
            <Tube from={[4.85, 3.55, z]} to={[4.85, 3.55, z + 1.25]} r={0.02} material={m.yellow} />
          </group>
        )
      })}
      <Tube from={[4.85, 3.0, 2.45]} to={[4.85, railH, 2.45]} r={0.025} material={m.yellow} />
      {/* access ladder, left front */}
      <group>
        {[-2.6, -3.15].map((z) => (
          <Tube key={z} from={[5.15, 0.35, z]} to={[4.55, 3.0, z]} r={0.03} material={m.yellow} />
        ))}
        {Array.from({ length: 7 }).map((_, i) => {
          const t = (i + 0.5) / 7
          return <Box key={i} size={[0.22, 0.03, 0.55]} position={[5.15 - 0.6 * t, 0.35 + 2.65 * t, -2.875]} material={m.dark} />
        })}
        <Tube from={[5.25, 1.2, -3.2]} to={[4.7, 4.0, -3.2]} r={0.022} material={m.yellow} />
      </group>
      {/* fire extinguisher at the top of the ladder */}
      <group position={[4.5, 3.05, -2.65]}>
        <mesh position={[0, 0.32, 0]} material={m.red} castShadow>
          <cylinderGeometry args={[0.09, 0.09, 0.58, 18]} />
        </mesh>
        <mesh position={[0, 0.63, 0]} material={m.red}>
          <sphereGeometry args={[0.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2]} />
        </mesh>
        <Box size={[0.05, 0.08, 0.05]} position={[0, 0.72, 0]} material={m.black} />
        <Box size={[0.2, 0.025, 0.04]} position={[0.07, 0.78, 0]} material={m.black} />
        {/* gauge, faces forward */}
        <group position={[0.08, 0.7, 0.05]} rotation={[0, Math.PI / 2, 0]}>
          <mesh material={m.chrome}>
            <circleGeometry args={[0.032, 16]} />
          </mesh>
          <mesh position={[0, 0, 0.001]} material={new THREE.MeshBasicMaterial({ color: '#f3f1ea' })}>
            <circleGeometry args={[0.027, 16]} />
          </mesh>
          <mesh position={[0, 0, 0.002]} rotation={[0, 0, extinguisherBad ? 2.4 : 0.1]} material={new THREE.MeshBasicMaterial({ color: extinguisherBad ? '#c8372d' : '#1f8a4c' })}>
            <planeGeometry args={[0.005, 0.05]} />
          </mesh>
        </group>
        {/* safety pin + tag */}
        {!extinguisherBad && (
          <group position={[0.02, 0.76, 0.06]}>
            <Box size={[0.008, 0.008, 0.06]} position={[0, 0, 0]} material={m.chrome} />
            <Box size={[0.05, 0.07, 0.004]} position={[0.02, -0.05, 0.04]} material={m.yellow} />
          </group>
        )}
        <Box size={[0.05, 0.3, 0.22]} position={[-0.11, 0.35, 0]} material={m.dark} />
      </group>
      {/* right side mirror */}
      <group position={[4.85, 3.9, 2.95]}>
        <Tube from={[0, -0.6, -0.1]} to={[0.4, 0, 0.25]} r={0.025} material={m.dark} />
        <group position={[0.42, 0.15, 0.25]} rotation={[0, 0.5, 0]}>
          <Box size={[0.06, 0.5, 0.36]} position={[0, 0, 0]} material={m.dark} />
          {!mirrorMissing && (
            <mesh position={[-0.032, 0, 0]} rotation={[0, -Math.PI / 2, 0]} material={m.chrome}>
              <planeGeometry args={[0.32, 0.46]} />
            </mesh>
          )}
        </group>
      </group>
    </group>
  )
}

function Hoist({ m, side, leak }: { m: TruckMats; side: number; leak: boolean }) {
  const z = side * 1.15
  return (
    <group>
      <Tube from={[0.6, 1.4, z]} to={[0.05, 2.2, z]} r={0.16} material={m.dark} />
      <Tube from={[0.15, 2.05, z]} to={[-0.15, 2.4, z]} r={0.1} material={m.chrome} />
      {leak && (
        <>
          {/* wet streaks down the barrel */}
          <Tube from={[0.33, 1.82, z + side * 0.13]} to={[0.58, 1.42, z + side * 0.12]} r={0.035} material={m.oil} />
          <Tube from={[0.25, 1.9, z + side * 0.1]} to={[0.4, 1.65, z + side * 0.15]} r={0.025} material={m.oil} />
          <mesh position={[0.6, 1.33, z + side * 0.12]} material={m.oil}>
            <sphereGeometry args={[0.035, 10, 8]} />
          </mesh>
        </>
      )}
    </group>
  )
}

function OilPuddle({ m, position }: { m: TruckMats; position: [number, number, number] }) {
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    const n = 28
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2
      const r = 0.55 + Math.sin(a * 3) * 0.12 + Math.sin(a * 7 + 1) * 0.06
      const x = Math.cos(a) * r * 1.3
      const y = Math.sin(a) * r
      if (i === 0) s.moveTo(x, y)
      else s.lineTo(x, y)
    }
    return new THREE.ShapeGeometry(s)
  }, [])
  return <mesh geometry={geo} position={position} rotation={[-Math.PI / 2, 0, 0.4]} material={m.oil} receiveShadow />
}

function Wheel({ m, position, outward, inner = false, cut = false, missingNut = false }: { m: TruckMats; position: [number, number, number]; outward: number; inner?: boolean; cut?: boolean; missingNut?: boolean }) {
  const tyreGeo = useMemo(() => {
    const pts = [
      [0.78, -0.4], [0.95, -0.46], [1.15, -0.47], [1.27, -0.43], [1.33, -0.32], [1.35, -0.12], [1.35, 0.12], [1.33, 0.32], [1.27, 0.43], [1.15, 0.47], [0.95, 0.46], [0.78, 0.4],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    return new THREE.LatheGeometry(pts, 72)
  }, [])
  const lugs = useRef<THREE.InstancedMesh>(null)
  const N = 34
  useLayoutEffect(() => {
    if (!lugs.current) return
    const d = new THREE.Object3D()
    let k = 0
    for (let i = 0; i < N; i++) {
      for (const half of [-1, 1]) {
        const a = ((i + (half > 0 ? 0.5 : 0)) / N) * Math.PI * 2
        d.position.set(Math.cos(a) * 1.36, half * 0.2, Math.sin(a) * 1.36)
        d.rotation.set(0, -a, half * 0.35)
        d.updateMatrix()
        lugs.current.setMatrixAt(k++, d.matrix)
      }
    }
    lugs.current.instanceMatrix.needsUpdate = true
  }, [])
  const nuts = 20
  const face = outward * 0.42
  return (
    <group position={position}>
      {/* tyre axis along z */}
      <group rotation={[Math.PI / 2, 0, 0]}>
        <mesh geometry={tyreGeo} material={m.rubber} castShadow receiveShadow />
        <instancedMesh ref={lugs} args={[undefined, undefined, N * 2]} material={m.rubber} castShadow>
          <boxGeometry args={[0.09, 0.36, 0.2]} />
        </instancedMesh>
      </group>
      {/* rim */}
      <mesh rotation={[Math.PI / 2, 0, 0]} material={m.rim} castShadow>
        <cylinderGeometry args={[0.8, 0.8, 0.82, 40, 1, true]} />
      </mesh>
      {!inner && (
        <group position={[0, 0, face]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} material={m.rim}>
            <cylinderGeometry args={[0.78, 0.78, 0.04, 40]} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, outward * 0.06]} material={m.dark} castShadow>
            <cylinderGeometry args={[0.38, 0.42, 0.12, 32]} />
          </mesh>
          {Array.from({ length: nuts }).map((_, i) => {
            if (missingNut && (i === 3 || i === 4)) return null
            const a = (i / nuts) * Math.PI * 2
            return (
              <mesh key={i} position={[Math.cos(a) * 0.55, Math.sin(a) * 0.55, outward * 0.05]} rotation={[Math.PI / 2, 0, 0]} material={m.steel}>
                <cylinderGeometry args={[0.035, 0.035, 0.07, 6]} />
              </mesh>
            )
          })}
          {missingNut && (
            // rust stain running down from the empty studs
            <mesh position={[Math.cos(0.7) * 0.55 + 0.02, Math.sin(0.7) * 0.55 - 0.16, outward * 0.025]} rotation={[0, outward > 0 ? 0 : Math.PI, -0.1]}>
              <planeGeometry args={[0.07, 0.32]} />
              <meshStandardMaterial color="#7a3d16" roughness={0.9} />
            </mesh>
          )}
        </group>
      )}
      {cut && (
        <group position={[0.4, 1.02, outward * 0.47]} rotation={[0, outward > 0 ? 0 : Math.PI, 0.6]}>
          <mesh scale={[1, 0.18, 0.2]}>
            <sphereGeometry args={[0.16, 18, 10]} />
            <meshStandardMaterial color="#030303" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0, -0.01]} scale={[1.15, 0.32, 0.12]}>
            <sphereGeometry args={[0.16, 18, 10]} />
            <meshStandardMaterial color="#4a4744" roughness={1} />
          </mesh>
        </group>
      )}
    </group>
  )
}

// inspection points. pos is where the marker sits, cam is where the camera goes
export type InspectionPoint = {
  id: TruckFault
  title: string
  check: string
  defect: string
  critical: boolean
  pos: [number, number, number]
  cam: [number, number, number]
}

export const INSPECTION_POINTS: InspectionPoint[] = [
  { id: 'isolator', title: 'Ground-level shutdown', check: 'E-stop guard in place, isolator switch undamaged.', defect: 'E-stop guard broken off. Someone can knock the stop or fail to reach it fast.', critical: true, pos: [4.7, 1.35, -2.95], cam: [7.2, 1.6, -4.6] },
  { id: 'tyreCut', title: 'Front left tyre', check: 'Sidewall free of cuts, bulges and exposed cord.', defect: 'Sidewall cut. A 90 t truck tyre can fail explosively. Tag out and call the tyre bay.', critical: true, pos: [FRONT_X + 0.4, 2.37, -2.95], cam: [5.8, 2.3, -6.4] },
  { id: 'headlight', title: 'Headlights', check: 'All four lamps working, lenses intact.', defect: 'Inner left lamp lens cracked and dead. Lighting is a go/no-go item on night shift.', critical: false, pos: [5.05, 1.75, -1.45], cam: [8.2, 2.2, -1.6] },
  { id: 'handrail', title: 'Deck handrails', check: 'Rails straight, every section secure.', defect: 'A handrail section is bent outward. Fall from height risk on the walkway.', critical: false, pos: [5.0, 4.0, 0.6], cam: [8.4, 4.8, 1.4] },
  { id: 'extinguisher', title: 'Fire extinguisher', check: 'Pin and tag fitted, gauge needle in the green.', defect: 'Safety pin missing and the gauge reads empty. Truck cannot run without a charged extinguisher.', critical: true, pos: [4.55, 3.8, -2.65], cam: [6.1, 4.3, -3.9] },
  { id: 'coolantLow', title: 'Coolant level', check: 'Level visible in the sight glass above the min mark.', defect: 'Coolant below the minimum mark. Report it and top up before start.', critical: false, pos: [4.66, 3.1, 1.4], cam: [6.0, 3.6, 2.6] },
  { id: 'mirror', title: 'Right side mirror', check: 'Mirror glass present and adjusted.', defect: 'Mirror glass missing. The right side of a haul truck is the operator\'s biggest blind spot.', critical: true, pos: [5.27, 4.05, 3.2], cam: [7.4, 4.6, 4.8] },
  { id: 'missingNut', title: 'Front right wheel nuts', check: 'Every wheel nut present, no rust trails.', defect: 'Two wheel nuts missing with a rust trail below. Wheel could come off. Tag out.', critical: true, pos: [FRONT_X, TYRE_R, 2.8], cam: [4.6, 1.6, 5.4] },
  { id: 'hoistLeak', title: 'Hoist cylinder', check: 'Cylinder barrel dry, no oil on the ground under it.', defect: 'Hydraulic oil weeping from the right hoist cylinder and a puddle underneath.', critical: false, pos: [0.4, 1.9, 1.7], cam: [1.5, 1.4, 4.6] },
  { id: 'rockInDuals', title: 'Rear duals', check: 'Nothing caught between the rear twin tyres.', defect: 'Rock jammed between the duals. It can cut the tyres or get thrown at speed.', critical: false, pos: [REAR_X + 0.4, 1.0, 3.3], cam: [0.6, 1.5, 6.1] },
]
