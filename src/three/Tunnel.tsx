import * as THREE from 'three'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import { fbm, concreteMaps, paintMaps, reflectiveMap, rockMaps } from './textures'
import { FONT } from './VRKit'
import { Prop, usePbr } from './assets'

// underground layout. main drive runs from the face (z=+6) down to a junction
// at z=-36. left (-x) goes to the refuge chamber, right (+x) is a fall of ground
export const W = 5
export const WALL_H = 2.6
export const ROOF_H = 4.0

export type Rect = { x0: number; x1: number; z0: number; z1: number }
export const WALKABLE: Rect[] = [
  { x0: -2.0, x1: 2.0, z0: -37.9, z1: 5.2 },
  { x0: -31.6, x1: 23.5, z0: -37.9, z1: -34.1 },
]
export const JUNCTION_Z = -36
export const CHAMBER_DOOR = new THREE.Vector3(-27.6, 0, -36)
export const WRONG_LINE_X = 6 // past here on the right branch counts as wrong way

export function clampToWalkable(p: THREE.Vector3) {
  let best: THREE.Vector3 | null = null
  let bestD = Infinity
  for (const r of WALKABLE) {
    const x = THREE.MathUtils.clamp(p.x, r.x0, r.x1)
    const z = THREE.MathUtils.clamp(p.z, r.z0, r.z1)
    const d = (x - p.x) ** 2 + (z - p.z) ** 2
    if (d < bestD) {
      bestD = d
      best = new THREE.Vector3(x, p.y, z)
    }
  }
  p.copy(best!)
}

function tunnelGeometry(start: THREE.Vector3, dir: THREE.Vector3, length: number, seed: number) {
  const up = new THREE.Vector3(0, 1, 0)
  const right = new THREE.Vector3().crossVectors(dir, up).normalize()
  // cross section: right wall up, arch over, left wall down
  const prof: [number, number][] = []
  const wallSteps = 6
  for (let i = 0; i <= wallSteps; i++) prof.push([W / 2, (i / wallSteps) * WALL_H])
  const archSteps = 14
  for (let i = 1; i < archSteps; i++) {
    const a = (i / archSteps) * Math.PI
    prof.push([Math.cos(a) * (W / 2), WALL_H + Math.sin(a) * (ROOF_H - WALL_H)])
  }
  for (let i = wallSteps; i >= 0; i--) prof.push([-W / 2, (i / wallSteps) * WALL_H])

  const steps = Math.max(2, Math.round(length / 0.35))
  const M = prof.length
  const pos = new Float32Array((steps + 1) * M * 3)
  const uv = new Float32Array((steps + 1) * M * 2)
  const p = new THREE.Vector3()
  let k = 0
  for (let s = 0; s <= steps; s++) {
    const t = (s / steps) * length
    let per = 0
    for (let j = 0; j < M; j++) {
      const [sx, sy] = prof[j]
      if (j > 0) per += Math.hypot(sx - prof[j - 1][0], sy - prof[j - 1][1])
      p.copy(start).addScaledVector(dir, t).addScaledVector(right, sx)
      p.y = sy
      // push the rock in and out so it is never a clean pipe
      const n = fbm(p.x * 0.09 + seed, p.z * 0.09 + p.y * 0.13, 1, 4, 3) - 0.5
      const fine = fbm(p.x * 0.6, p.z * 0.6 + p.y * 0.5, 1, 2, 9) - 0.5
      const amt = (n * 0.9 + fine * 0.18) * (sy < 0.1 ? 0.2 : 1)
      const nx = sx === 0 ? 0 : Math.sign(sx) * (sy <= WALL_H ? 1 : Math.abs(Math.cos(Math.acos(THREE.MathUtils.clamp(sx / (W / 2), -1, 1)))))
      const ny = sy <= WALL_H ? 0 : (sy - WALL_H) / (ROOF_H - WALL_H)
      p.addScaledVector(right, nx * amt)
      p.y += ny * amt
      pos[k * 3] = p.x
      pos[k * 3 + 1] = p.y
      pos[k * 3 + 2] = p.z
      uv[k * 2] = per / 3
      uv[k * 2 + 1] = t / 3
      k++
    }
  }
  const idx: number[] = []
  for (let s = 0; s < steps; s++) {
    for (let j = 0; j < M - 1; j++) {
      const a = s * M + j
      const b = (s + 1) * M + j
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function rockWall(width: number, height: number, seed: number) {
  const g = new THREE.PlaneGeometry(width, height, 40, 30)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    p.setZ(i, (fbm(x * 0.2 + seed, y * 0.2, 1, 5, 21) - 0.5) * 1.4)
  }
  g.computeVertexNormals()
  return g
}

export function Mine({ powerOn, alarm, smoke }: { powerOn: boolean; alarm: boolean; smoke: number }) {
  const rockPbr = usePbr('rock_face', [1, 1], '#b5aca2')
  const floorPbr = usePbr('brown_mud_rocks_01', [22, 17], '#a89c90')
  const mats = useMemo(() => {
    const rock = new THREE.MeshStandardMaterial({ ...rockPbr, side: THREE.DoubleSide })
    rock.normalScale.set(1.6, 1.6)
    const floor = new THREE.MeshStandardMaterial({ ...floorPbr })
    const water = new THREE.MeshPhysicalMaterial({ color: '#4a443b', roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.45 })
    const duct = new THREE.MeshStandardMaterial({ color: '#d4a417', roughness: 0.6 })
    const cable = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.5 })
    const plate = new THREE.MeshStandardMaterial({ color: '#7d7a72', roughness: 0.5, metalness: 0.8 })
    const steel = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#c8ccc6', 0.6, 40, 1), metalness: 1, roughness: 1 })
    const green = new THREE.MeshStandardMaterial({ map: reflectiveMap(), emissive: '#ffffff', emissiveMap: reflectiveMap(), emissiveIntensity: 0.25, roughness: 0.4 })
    const concrete = new THREE.MeshStandardMaterial({ ...concreteMaps(1), roughness: 1 })
    return { rock, floor, water, duct, cable, plate, steel, green, concrete }
  }, [rockPbr, floorPbr])

  const segs = useMemo(
    () => [
      tunnelGeometry(new THREE.Vector3(0, 0, 6), new THREE.Vector3(0, 0, -1), 39.5, 1),
      tunnelGeometry(new THREE.Vector3(-2.4, 0, JUNCTION_Z), new THREE.Vector3(-1, 0, 0), 32, 7),
      tunnelGeometry(new THREE.Vector3(2.4, 0, JUNCTION_Z), new THREE.Vector3(1, 0, 0), 22.5, 13),
    ],
    [],
  )
  const endWall = useMemo(() => rockWall(6, 4.6, 5), [])

  return (
    <group>
      {segs.map((g, i) => (
        <mesh key={i} geometry={g} material={mats.rock} receiveShadow castShadow />
      ))}
      {/* junction box: roof + back wall */}
      <mesh position={[0, ROOF_H - 0.15, JUNCTION_Z]} rotation={[Math.PI / 2, 0, 0]} material={mats.rock}>
        <planeGeometry args={[5.4, 5.4, 10, 10]} />
      </mesh>
      <mesh geometry={endWall} position={[0, 2, JUNCTION_Z - 2.6]} material={mats.rock} />
      {/* ends */}
      <mesh geometry={endWall} position={[0, 2, 6.2]} rotation={[0, Math.PI, 0]} material={mats.rock} />
      <mesh geometry={endWall} position={[-34.2, 2, JUNCTION_Z]} rotation={[0, Math.PI / 2, 0]} material={mats.rock} />
      <mesh geometry={endWall} position={[25.2, 2, JUNCTION_Z]} rotation={[0, -Math.PI / 2, 0]} material={mats.rock} />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-4, 0.01, -16]} material={mats.floor} receiveShadow>
        <planeGeometry args={[64, 50]} />
      </mesh>
      {[[0.6, -8, 1.3], [-0.8, -22, 0.9], [-14, JUNCTION_Z + 0.5, 1.6]].map(([x, z, s], i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, i]} position={[x, 0.025, z]} scale={[s * 1.4, s, 1]} material={mats.water}>
          <circleGeometry args={[0.8, 24]} />
        </mesh>
      ))}

      <RoofBolts mat={mats.plate} />
      {/* vent duct along the main drive */}
      <mesh position={[1.3, 3.3, -15]} rotation={[Math.PI / 2, 0, 0]} material={mats.duct}>
        <cylinderGeometry args={[0.32, 0.32, 42, 16, 1, true]} />
      </mesh>
      {Array.from({ length: 14 }).map((_, i) => (
        <mesh key={i} position={[1.3, 3.3, 5 - i * 3]} rotation={[Math.PI / 2, 0, 0]} material={mats.cable}>
          <torusGeometry args={[0.33, 0.025, 6, 20]} />
        </mesh>
      ))}
      {/* cables hung on the left wall */}
      {[0.0, 0.12, 0.24].map((dy) => (
        <mesh key={dy} position={[-2.25, 2.2 + dy, -15]} rotation={[Math.PI / 2, 0, 0]} material={mats.cable}>
          <cylinderGeometry args={[0.035, 0.035, 42, 8]} />
        </mesh>
      ))}

      <DriveLights on={powerOn} />
      <Prop name="power_box_01" position={[2.2, 1.5, 3]} rotation={[0, -Math.PI / 2, 0]} />
      <Prop name="metal_toolbox" position={[1.6, 0.02, 4.6]} rotation={[0, 0.4, 0]} />
      <Prop name="metal_jerrycan" position={[-1.8, 0.02, 4.2]} rotation={[0, 1.2, 0]} />
      {alarm && <Strobe position={[-1.9, 3.0, -2]} color="#ff8a1a" />}
      {alarm && <Strobe position={[1.9, 3.0, JUNCTION_Z + 2]} color="#ff8a1a" />}

      {/* escape route signage */}
      <EscapeSign position={[1.9, 1.7, JUNCTION_Z - 2.3]} rotation={[0, 0, 0]} text="Refuge chamber 28 m" left />
      {Array.from({ length: 5 }).map((_, i) => (
        <mesh key={i} position={[-2.15, 1.2, -4 - i * 7]} rotation={[0, Math.PI / 2, 0]} material={mats.green}>
          <planeGeometry args={[0.5, 0.25]} />
        </mesh>
      ))}
      {Array.from({ length: 4 }).map((_, i) => (
        <mesh key={`l${i}`} position={[-6 - i * 6, 1.2, JUNCTION_Z + 2.25]} rotation={[0, Math.PI, 0]} material={mats.green}>
          <planeGeometry args={[0.5, 0.25]} />
        </mesh>
      ))}
      <DangerBoard position={[6.5, 1.8, JUNCTION_Z + 2.2]} />
      <FallOfGround />

      <RefugeChamber steel={mats.steel} />
      <ambientLight intensity={powerOn ? 0.14 : 0.07} color="#9fb2c4" />
      <SmokeFog smoke={smoke} />
    </group>
  )
}

function RoofBolts({ mat }: { mat: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const pts = useMemo(() => {
    const out: THREE.Matrix4[] = []
    const d = new THREE.Object3D()
    const add = (x: number, z: number, along: 'x' | 'z') => {
      for (const off of [-1.4, 0, 1.4]) {
        const px = along === 'z' ? x + off : x
        const pz = along === 'z' ? z : z + off
        const y = ROOF_H - 0.1 - Math.abs(off) * 0.35
        d.position.set(px, y, pz)
        d.rotation.set(0, (px * 13 + pz) % 1, 0)
        d.updateMatrix()
        out.push(d.matrix.clone())
      }
    }
    for (let z = 4; z > -33; z -= 1.6) add(0, z, 'z')
    for (let x = -4; x > -33; x -= 1.6) add(x, JUNCTION_Z, 'x')
    for (let x = 4; x < 22; x += 1.6) add(x, JUNCTION_Z, 'x')
    return out
  }, [])
  useLayoutEffect(() => {
    pts.forEach((m, i) => ref.current!.setMatrixAt(i, m))
    ref.current!.instanceMatrix.needsUpdate = true
  }, [pts])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, pts.length]} material={mat}>
      <boxGeometry args={[0.22, 0.03, 0.22]} />
    </instancedMesh>
  )
}

function DriveLights({ on }: { on: boolean }) {
  const zs = [2, -10, -22, -33]
  return (
    <>
      {zs.map((z) => (
        <group key={z} position={[-2.05, 2.75, z]}>
          {/* caged bulkhead lamp on the wall */}
          <Prop name="industrial_caged_sconce" rotation={[0, Math.PI / 2, 0]} shadows={false} />
          <mesh position={[0.25, -0.02, 0]}>
            <sphereGeometry args={[0.07, 12, 8]} />
            <meshStandardMaterial color="#ddd" emissive={on ? '#fff4dc' : '#000'} emissiveIntensity={on ? 4 : 0} />
          </mesh>
          {on && <pointLight intensity={7} distance={12} decay={1.6} color="#ffefd6" position={[0.6, 0, 0]} />}
        </group>
      ))}
    </>
  )
}

function Strobe({ position, color }: { position: [number, number, number]; color: string }) {
  const l = useRef<THREE.PointLight>(null)
  const m = useRef<THREE.MeshStandardMaterial>(null)
  useFrame(({ clock }) => {
    const on = Math.sin(clock.elapsedTime * 9) > 0.55 ? 1 : 0
    if (l.current) l.current.intensity = on * 9
    if (m.current) m.current.emissiveIntensity = 0.3 + on * 4
  })
  return (
    <group position={position}>
      <mesh>
        <cylinderGeometry args={[0.08, 0.09, 0.16, 14]} />
        <meshStandardMaterial ref={m} color={color} emissive={color} />
      </mesh>
      <pointLight ref={l} color={color} distance={12} decay={1.5} />
    </group>
  )
}

function EscapeSign({ position, rotation, text, left }: { position: [number, number, number]; rotation: [number, number, number]; text: string; left?: boolean }) {
  return (
    <group position={position} rotation={rotation}>
      <mesh>
        <boxGeometry args={[1.6, 0.62, 0.03]} />
        <meshStandardMaterial color="#1f7a44" emissive="#1f7a44" emissiveIntensity={0.25} roughness={0.5} />
      </mesh>
      <Text font={FONT} fontSize={0.15} color="#ffffff" position={[0.12, 0.08, 0.02]} anchorX="center" anchorY="middle">
        {text}
      </Text>
      <Text font={FONT} fontSize={0.12} color="#ffffff" position={[0.12, -0.13, 0.02]} anchorX="center" anchorY="middle">
        Escape route
      </Text>
      {/* arrow */}
      <mesh position={[-0.6, 0, 0.02]} rotation={[0, 0, left ? Math.PI / 2 : -Math.PI / 2]}>
        <coneGeometry args={[0.13, 0.2, 3]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  )
}

function DangerBoard({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation={[0, Math.PI, 0]}>
      <mesh>
        <boxGeometry args={[1.4, 0.5, 0.03]} />
        <meshStandardMaterial color="#b3261e" roughness={0.6} />
      </mesh>
      <Text font={FONT} fontSize={0.13} color="#ffffff" position={[0, 0.07, 0.02]} anchorX="center" anchorY="middle">
        No entry
      </Text>
      <Text font={FONT} fontSize={0.09} color="#ffffff" position={[0, -0.1, 0.02]} anchorX="center" anchorY="middle">
        Barricaded, bad ground
      </Text>
    </group>
  )
}

function FallOfGround() {
  const rocks = useMemo(() => {
    const out: { p: [number, number, number]; s: number; r: number }[] = []
    for (let i = 0; i < 46; i++) {
      const t = i / 46
      out.push({
        p: [19 + t * 5 + Math.sin(i * 3.1) * 1.2, 0.2 + (1 - Math.abs(Math.sin(i * 1.7))) * t * 2.2, JUNCTION_Z + Math.sin(i * 7.3) * 2],
        s: 0.3 + Math.abs(Math.sin(i * 5.7)) * 0.6,
        r: i,
      })
    }
    return out
  }, [])
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ ...rockMaps(1, '#6e665c'), roughness: 1, bumpScale: 4 }), [])
  return (
    <group>
      {rocks.map((k, i) => (
        <mesh key={i} position={k.p} rotation={[k.r, k.r * 2, 0]} scale={k.s} material={mat} castShadow receiveShadow>
          <dodecahedronGeometry args={[1, 0]} />
        </mesh>
      ))}
    </group>
  )
}

function RefugeChamber({ steel }: { steel: THREE.Material }) {
  const strobe = useRef<THREE.PointLight>(null)
  useFrame(({ clock }) => {
    if (strobe.current) strobe.current.intensity = Math.sin(clock.elapsedTime * 3) > 0 ? 8 : 2
  })
  return (
    <group position={[-31, 0, JUNCTION_Z]}>
      <mesh position={[0, 1.25, 0]} material={steel} castShadow receiveShadow>
        <boxGeometry args={[6, 2.5, 3]} />
      </mesh>
      {/* ribs */}
      {[-2.4, -1.2, 0, 1.2, 2.4].map((x) => (
        <mesh key={x} position={[x, 1.25, 0]} material={steel}>
          <boxGeometry args={[0.08, 2.56, 3.06]} />
        </mesh>
      ))}
      {/* door on the +x end */}
      <mesh position={[3.02, 1.05, 0]}>
        <boxGeometry args={[0.06, 1.9, 0.95]} />
        <meshStandardMaterial color="#2a6e45" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[3.07, 1.0, 0.33]}>
        <boxGeometry args={[0.06, 0.35, 0.05]} />
        <meshStandardMaterial color="#d8d8d0" metalness={0.8} roughness={0.3} />
      </mesh>
      <Text font={FONT} fontSize={0.24} color="#ffffff" position={[3.04, 2.2, 0]} rotation={[0, Math.PI / 2, 0]} anchorX="center" anchorY="middle">
        Refuge chamber
      </Text>
      <mesh position={[3.04, 2.58, 0.9]}>
        <sphereGeometry args={[0.09, 12, 8]} />
        <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={3} />
      </mesh>
      <pointLight ref={strobe} position={[3.6, 2.4, 0.9]} color="#3ddc84" distance={14} decay={1.4} />
      <pointLight position={[4.5, 2.2, 0]} color="#e8f0ff" intensity={3} distance={7} />
    </group>
  )
}

function SmokeFog({ smoke }: { smoke: number }) {
  // fog density follows the smoke level, set from the drill logic
  const fog = useMemo(() => new THREE.FogExp2('#262321', 0.02), [])
  useFrame(({ scene }, dt) => {
    scene.fog = fog
    fog.density = THREE.MathUtils.damp(fog.density, 0.015 + smoke * 0.16, 2, dt)
    const c = 0.11 + smoke * 0.08
    fog.color.setRGB(c, c * 0.95, c * 0.9)
    scene.background = fog.color
  })
  return null
}
