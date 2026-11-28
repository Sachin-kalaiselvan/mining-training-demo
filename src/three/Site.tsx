import * as THREE from 'three'
import { useMemo } from 'react'
import { Environment, Lightformer, Sky, Sparkles } from '@react-three/drei'
import { useSiteMats } from './mats'

// open pit at first light. the truck stands on the ready line

export function PitSite({ shadows = true, plant = false }: { shadows?: boolean; plant?: boolean }) {
  const m = useSiteMats()
  const pitGeo = useMemo(() => {
    // stepped bench profile, revolved into a partial bowl
    const pts: THREE.Vector2[] = []
    let r = 70
    let y = -2
    for (let i = 0; i < 9; i++) {
      pts.push(new THREE.Vector2(r, y))
      r += 4 + (i % 2) * 2
      pts.push(new THREE.Vector2(r + 1.5, y + 0.4))
      y += 11
      r += 8
      pts.push(new THREE.Vector2(r, y))
    }
    return new THREE.LatheGeometry(pts, 96, Math.PI * 0.15, Math.PI * 1.45)
  }, [])
  return (
    <group>
      <Sky sunPosition={[120, 18, -60]} turbidity={9} rayleigh={2.2} mieCoefficient={0.012} mieDirectionalG={0.9} />
      <fog attach="fog" args={['#bdb3a6', 55, 320]} />
      <hemisphereLight args={['#f4dcc0', '#6a5444', 1.0]} />
      <directionalLight
        position={[60, 22, -30]}
        intensity={4.6}
        color="#ffe0bb"
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={plant ? -26 : -14}
        shadow-camera-right={plant ? 26 : 14}
        shadow-camera-top={plant ? 26 : 14}
        shadow-camera-bottom={plant ? -26 : -14}
        shadow-camera-far={140}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#ffd6a6" position={[30, 8, -15]} scale={[30, 8, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#a9c2d8" position={[-20, 20, 10]} scale={[40, 20, 1]} />
        <Lightformer form="ring" intensity={0.6} color="#ffffff" position={[0, 30, 0]} scale={12} />
        <mesh scale={100}>
          <sphereGeometry args={[1, 32, 16]} />
          <meshBasicMaterial color="#6b5546" side={THREE.BackSide} />
        </mesh>
      </Environment>

      <mesh rotation={[-Math.PI / 2, 0, 0]} material={m.ground} receiveShadow>
        <circleGeometry args={[300, 64]} />
      </mesh>
      <mesh geometry={pitGeo} material={m.bench} receiveShadow position={[10, 0, 0]} />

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
      <Sparkles count={160} scale={[40, 8, 40]} position={[0, 4, 0]} size={2.2} speed={0.25} opacity={0.35} color="#e8c9a0" noise={1.5} />
    </group>
  )
}

function Berm({ z }: { z: number }) {
  const m = useSiteMats()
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
  return <mesh geometry={geo} material={m.bench} position={[0, 0, z]} rotation={[0, 0, Math.PI / 2]} receiveShadow castShadow />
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
