import * as THREE from 'three'
import { Suspense, useEffect, type ReactNode } from 'react'
import { create } from 'zustand'
import { Canvas } from '@react-three/fiber'
import { XR, createXRStore, useXR } from '@react-three/xr'
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'

// true once everything inside the canvas has finished loading (textures, models, hdri)
export const useSceneReady = create<{ ready: boolean }>(() => ({ ready: false }))

function ReadyFlag() {
  useEffect(() => {
    useSceneReady.setState({ ready: true })
    return () => useSceneReady.setState({ ready: false })
  }, [])
  return null
}

export const xrStore = createXRStore({
  controller: { teleportPointer: true },
  hand: { teleportPointer: true },
  emulate: false,
})

type Props = {
  children: ReactNode
  camera?: { position: [number, number, number]; fov?: number }
  bloom?: number
  ao?: boolean
  exposure?: number
  className?: string
}

export function Stage({ children, camera = { position: [10, 4, 10], fov: 40 }, bloom = 0.35, ao = true, exposure = 1, className }: Props) {
  return (
    <Canvas
      className={className}
      shadows
      dpr={[1, 1.75]}
      camera={{ position: camera.position, fov: camera.fov ?? 40, near: 0.05, far: 900 }}
      gl={{ antialias: false, toneMapping: THREE.NoToneMapping, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = exposure
      }}
    >
      <XR store={xrStore}>
        <Suspense fallback={null}>
          {children}
          <ReadyFlag />
        </Suspense>
        <Post bloom={bloom} ao={ao} />
      </XR>
    </Canvas>
  )
}

// post stack only on flat screens, headsets render straight
function Post({ bloom, ao }: { bloom: number; ao: boolean }) {
  const session = useXR((s) => s.session)
  if (session) return null
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {ao ? <N8AO aoRadius={1.2} intensity={2.2} distanceFalloff={0.8} quality="medium" halfRes /> : <></>}
      <Bloom mipmapBlur intensity={bloom} luminanceThreshold={0.9} luminanceSmoothing={0.2} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <Vignette eskil={false} offset={0.25} darkness={0.55} />
      <SMAA />
    </EffectComposer>
  )
}
