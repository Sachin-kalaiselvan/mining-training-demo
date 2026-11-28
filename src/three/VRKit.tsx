import * as THREE from 'three'
import { useRef, useState, type ReactNode } from 'react'
import { RoundedBox, Text } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'

export const FONT = `${import.meta.env.BASE_URL}fonts/barlow-condensed-latin-600-normal.woff`
export const FONT_BODY = `${import.meta.env.BASE_URL}fonts/barlow-latin-500-normal.woff`

// in-headset UI pieces. html panels do not exist inside a VR session

export function VRBoard({ width = 1.1, height = 0.7, children, position, rotation }: { width?: number; height?: number; children: ReactNode; position: [number, number, number]; rotation?: [number, number, number] }) {
  return (
    <group position={position} rotation={rotation}>
      <RoundedBox args={[width, height, 0.03]} radius={0.015} smoothness={2}>
        <meshStandardMaterial color="#dcdfdc" roughness={0.8} />
      </RoundedBox>
      <mesh position={[0, height / 2 - 0.012, 0.017]}>
        <planeGeometry args={[width, 0.024]} />
        <meshBasicMaterial color="#f2b705" />
      </mesh>
      <group position={[0, 0, 0.02]}>{children}</group>
    </group>
  )
}

export function VRText({ children, size = 0.05, color = '#1b1f23', position, maxWidth, anchorX = 'left', body = false }: { children: string; size?: number; color?: string; position: [number, number, number]; maxWidth?: number; anchorX?: 'left' | 'center' | 'right'; body?: boolean }) {
  return (
    <Text font={body ? FONT_BODY : FONT} fontSize={size} color={color} position={position} maxWidth={maxWidth} anchorX={anchorX} anchorY="top" lineHeight={1.25}>
      {children}
    </Text>
  )
}

export function VRButton3D({ label, onClick, position, width = 0.32, tone = 'dark' }: { label: string; onClick: () => void; position: [number, number, number]; width?: number; tone?: 'dark' | 'go' | 'stop' | 'hivis' }) {
  const [hover, setHover] = useState(false)
  const g = useRef<THREE.Group>(null)
  const bg = { dark: '#1e2328', go: '#2e8b57', stop: '#c8372d', hivis: '#f2b705' }[tone]
  const fg = tone === 'hivis' ? '#1b1f23' : '#ffffff'
  useFrame((_, dt) => {
    if (!g.current) return
    const t = hover ? 1.06 : 1
    g.current.scale.setScalar(THREE.MathUtils.damp(g.current.scale.x, t, 14, dt))
  })
  return (
    <group ref={g} position={position}>
      <RoundedBox
        args={[width, 0.09, 0.02]}
        radius={0.008}
        smoothness={2}
        onClick={(e) => {
          e.stopPropagation()
          onClick()
        }}
        onPointerOver={() => setHover(true)}
        onPointerOut={() => setHover(false)}
      >
        <meshStandardMaterial color={bg} emissive={bg} emissiveIntensity={hover ? 0.35 : 0} roughness={0.6} />
      </RoundedBox>
      <Text font={FONT} fontSize={0.04} color={fg} position={[0, 0, 0.012]} anchorX="center" anchorY="middle">
        {label}
      </Text>
    </group>
  )
}
