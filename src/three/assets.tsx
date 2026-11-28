import * as THREE from 'three'
import { useMemo } from 'react'
import { useGLTF, useTexture } from '@react-three/drei'

// real scanned CC0 assets from Poly Haven, see ASSETS.md
const base = import.meta.env.BASE_URL + 'assets/'
export const HDRI_SKY = base + 'hdri/sky.hdr'
export const HDRI_WORKSHOP = base + 'hdri/workshop.hdr'
// where the sun sits in sky.hdr, so the shadow casting light lines up with it
export const SUN_DIR = new THREE.Vector3(0.554, 0.743, 0.375).normalize()

export type PbrName = 'rocky_gravel' | 'quarry_wall' | 'rock_face' | 'concrete_floor_worn_001' | 'brown_mud_rocks_01'

// diffuse + normal + arm (ao, rough, metal packed) as material props, tiled
export function usePbr(name: PbrName, repeat: [number, number] = [1, 1], tint?: string) {
  const t = useTexture({
    map: `${base}tex/${name}/diff.jpg`,
    normalMap: `${base}tex/${name}/nor.jpg`,
    arm: `${base}tex/${name}/arm.jpg`,
  })
  return useMemo(() => {
    const prep = (src: THREE.Texture, srgb: boolean) => {
      const c = src.clone()
      c.wrapS = c.wrapT = THREE.RepeatWrapping
      c.repeat.set(repeat[0], repeat[1])
      c.anisotropy = 8
      c.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
      c.needsUpdate = true
      return c
    }
    const arm = prep(t.arm, false)
    return {
      map: prep(t.map, true),
      normalMap: prep(t.normalMap, false),
      aoMap: arm,
      roughnessMap: arm,
      metalnessMap: arm,
      color: new THREE.Color(tint ?? '#ffffff'),
    }
  }, [t, repeat[0], repeat[1], tint])
}

export type PropName =
  | 'barrel_03'
  | 'metal_jerrycan'
  | 'old_tyre'
  | 'tool_cart'
  | 'metal_tool_chest'
  | 'worn_metal_rack'
  | 'industrial_caged_sconce'
  | 'power_box_01'
  | 'korean_fire_extinguisher_01'
  | 'propane_tank'
  | 'metal_toolbox'

type PropProps = {
  name: PropName
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: number
  shadows?: boolean
}

export function Prop({ name, position, rotation, scale = 1, shadows = true }: PropProps) {
  const { scene } = useGLTF(`${base}models/${name}/${name}.gltf`)
  const obj = useMemo(() => {
    const c = scene.clone(true)
    c.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.castShadow = shadows
        m.receiveShadow = true
      }
    })
    return c
  }, [scene, shadows])
  return <primitive object={obj} position={position} rotation={rotation} scale={scale} />
}
