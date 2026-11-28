import * as THREE from 'three'
import { useMemo } from 'react'
import { Environment, Sparkles } from '@react-three/drei'
import { HDRI_SKY, Prop, SUN_DIR, usePbr } from './assets'

// open pit at first light. the truck stands on the ready line

export function PitSite({ shadows = true, plant = false }: { shadows?: boolean; plant?: boolean }) {
  const ground = usePbr('rocky_gravel', [90, 90], '#bdb8b1')
  const bench = usePbr('quarry_wall', [40, 5], '#d8c6b2')
  const sun = useMemo(() => SUN_DIR.clone().multiplyScalar(70).toArray() as [number, number, number], [])
  const pitGeo = useMemo(() => {
    // stepped bench profile, revolved into a partial bowl
    const pts: THREE.Vector2[] = []
    let r = 95
    let y = -1
    for (let i = 0; i < 6; i++) {
      pts.push(new THREE.Vector2(r, y))
      r += 7 + (i % 2) * 3
      pts.push(new THREE.Vector2(r + 1.5, y + 0.4))
      y += 9
      r += 6
      pts.push(new THREE.Vector2(r, y))
    }
    return new THREE.LatheGeometry(pts, 96, Math.PI * 0.15, Math.PI * 1.45)
  }, [])
  return (
    <group>
      <Environment files={HDRI_SKY} background environmentIntensity={0.85} backgroundIntensity={1} />
      <fog attach="fog" args={['#c3cbd3', 90, 420]} />
      <directionalLight
        position={sun}
        intensity={3.4}
        color="#fff1dd"
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={plant ? -26 : -14}
        shadow-camera-right={plant ? 26 : 14}
        shadow-camera-top={plant ? 26 : 14}
        shadow-camera-bottom={plant ? -26 : -14}
        shadow-camera-far={160}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />

      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[300, 64]} />
        <meshStandardMaterial {...ground} />
      </mesh>
      <mesh geometry={pitGeo} receiveShadow position={[10, 0, 0]}>
        <meshStandardMaterial {...bench} side={THREE.DoubleSide} />
      </mesh>
      <SiteProps plant={plant} />

      {/* safety berm along the haul road */}
      <Berm z={-12} />
      <Berm z={14} />
      {/* ready line marking */}
      <mesh visible={!plant} rotation={[-Math.PI / 2, 0, 0]} position={[7.6, 0.01, 0]}>
        <planeGeometry args={[0.35, 12]} />
        <meshStandardMaterial color="#e8dcc0" roughness={0.9} />
      </mesh>
      <LightTower position={[-10, 0, -9]} />
      {!plant && [[8.5, -5], [8.5, 5], [-7, 6.5]].map(([x, z]) => (
        <Cone key={`${x}${z}`} position={[x, 0, z]} />
      ))}
      <Sparkles count={160} scale={[40, 8, 40]} position={[0, 4, 0]} size={2.2} speed={0.25} opacity={0.22} color="#e8d9c4" noise={1.5} />
    </group>
  )
}

function Berm({ z }: { z: number }) {
  const bench = usePbr('quarry_wall', [10, 2], '#e6cdb0')
  const geo = useMemo(() => {
    const g = new THREE.CylinderGeometry(1, 1, 60, 10, 30, false, 0, Math.PI)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const y = p.getY(i)
      const zz = p.getZ(i)
      const j = Math.sin(y * 0.7) * 0.15 + Math.sin(y * 2.3 + x) * 0.08
      p.setXYZ(i, x * (1.6 + j), y, zz * (1.1 + j))
    }
    g.computeVertexNormals()
    return g
  }, [])
  return (
    <mesh geometry={geo} position={[0, 0, z]} rotation={[0, 0, Math.PI / 2]} receiveShadow castShadow>
      <meshStandardMaterial {...bench} />
    </mesh>
  )
}

// scanned props so the site reads as a working ready line, not a showroom
function SiteProps({ plant }: { plant: boolean }) {
  return (
    <group>
      {/* fuel and oil corner by the light tower */}
      <Prop name="barrel_03" position={[-12.4, 0, -6.6]} />
      <Prop name="barrel_03" position={[-11.7, 0, -6.2]} rotation={[0, 1.1, 0]} />
      <Prop name="barrel_03" position={[-12.1, 0, -5.5]} rotation={[0, 2.3, 0]} />
      <Prop name="metal_jerrycan" position={[-11.2, 0, -5.4]} rotation={[0, 0.4, 0]} />
      <Prop name="propane_tank" position={[-8.3, 0, -8.4]} />
      <Prop name="power_box_01" position={[-10, 0.75, -8.33]} />
      {!plant && (
        <>
          <Prop name="old_tyre" position={[9.6, 0.3, 6.8]} rotation={[0, 0.5, 0.25]} scale={1.2} />
          <Prop name="metal_toolbox" position={[9.2, 0, -6.3]} rotation={[0, -0.6, 0]} />
        </>
      )}
    </group>
  )
}

function Cone({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.03, 0]} castShadow>
        <boxGeometry args={[0.42, 0.06, 0.42]} />
        <meshStandardMaterial color="#1b1b1b" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.4, 0]} castShadow>
        <coneGeometry args={[0.16, 0.72, 20]} />
        <meshStandardMaterial color="#e4581c" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.105, 0.125, 0.1, 20]} />
        <meshStandardMaterial color="#f2f2ee" roughness={0.3} metalness={0.4} />
      </mesh>
    </group>
  )
}

export function LightTower({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.6, 0]} castShadow>
        <boxGeometry args={[2.6, 1.2, 1.3]} />
        <meshStandardMaterial color="#d7d2c4" roughness={0.7} />
      </mesh>
      <mesh position={[0, 5, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.12, 8.5, 10]} />
        <meshStandardMaterial color="#8d8d87" metalness={0.8} roughness={0.4} />
      </mesh>
      {[-0.45, 0.45].map((x) =>
        [-0.3, 0.3].map((y) => (
          <mesh key={`${x}${y}`} position={[x + 0.1, 9 + y, 0]} rotation={[0, Math.PI / 2, 0]}>
            <boxGeometry args={[0.7, 0.5, 0.15]} />
            <meshStandardMaterial color="#fff6dc" emissive="#fff0c8" emissiveIntensity={3} />
          </mesh>
        )),
      )}
      <pointLight position={[1, 9, 0]} intensity={60} distance={30} color="#fff1d0" />
    </group>
  )
}
