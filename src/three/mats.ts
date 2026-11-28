import * as THREE from 'three'
import { useMemo } from 'react'
import { concreteMaps, groundMaps, hazardMap, paintMaps, rockMaps, rubberMaps, steelMaps } from './textures'

// shared materials, built once per mount
export function useTruckMats() {
  return useMemo(() => {
    const yellow = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#f0b412', 0.3, 2), metalness: 1, roughness: 0.7, envMapIntensity: 1 })
    const yellowBody = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#e9ad10', 0.5, 5, 2), metalness: 1, roughness: 0.78, envMapIntensity: 0.9 })
    const dark = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#2b2d2f', 0.6, 8), metalness: 1, roughness: 1 })
    const frame = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#3a3a36', 0.8, 11, 2), metalness: 1, roughness: 1 })
    const rubber = new THREE.MeshStandardMaterial({ ...rubberMaps(2), roughness: 1, metalness: 0 })
    const rim = new THREE.MeshStandardMaterial({ color: '#ffffff', ...paintMaps('#c9c4b8', 0.8, 13), metalness: 1, roughness: 1 })
    const steel = new THREE.MeshStandardMaterial({ ...steelMaps(1), metalness: 1, roughness: 1 })
    const chrome = new THREE.MeshStandardMaterial({ color: '#e8e8e8', metalness: 1, roughness: 0.12 })
    const glass = new THREE.MeshPhysicalMaterial({ color: '#2a3a40', metalness: 0, roughness: 0.05, transmission: 0, opacity: 0.85, transparent: true, clearcoat: 1, envMapIntensity: 1.6 })
    const lens = new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: '#fff3cc', emissiveIntensity: 2.2, roughness: 0.2 })
    const lensDead = new THREE.MeshStandardMaterial({ color: '#5c5a52', roughness: 0.4, metalness: 0.2 })
    const red = new THREE.MeshStandardMaterial({ color: '#b3261e', roughness: 0.45, metalness: 0.1 })
    const amber = new THREE.MeshStandardMaterial({ color: '#ff9a1f', emissive: '#ff7a00', emissiveIntensity: 1.5, roughness: 0.3 })
    const hazard = new THREE.MeshStandardMaterial({ map: hazardMap(1), roughness: 0.7 })
    const oil = new THREE.MeshPhysicalMaterial({ color: '#120d06', roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 })
    const black = new THREE.MeshStandardMaterial({ color: '#111213', roughness: 0.8 })
    const coolant = new THREE.MeshStandardMaterial({ color: '#46c46a', emissive: '#1e6b33', emissiveIntensity: 0.4, roughness: 0.2, transparent: true, opacity: 0.9 })
    const sightGlass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.25, clearcoat: 1 })
    const rock = new THREE.MeshStandardMaterial({ ...rockMaps(1), roughness: 1, bumpScale: 3 })
    return { yellow, yellowBody, dark, frame, rubber, rim, steel, chrome, glass, lens, lensDead, red, amber, hazard, oil, black, coolant, sightGlass, rock }
  }, [])
}

export type TruckMats = ReturnType<typeof useTruckMats>

export function useSiteMats() {
  return useMemo(() => {
    const ground = new THREE.MeshStandardMaterial({ ...groundMaps(14), roughness: 1, bumpScale: 2.5 })
    const bench = new THREE.MeshStandardMaterial({ ...rockMaps(6, '#8a6f55'), roughness: 1, bumpScale: 4, side: THREE.DoubleSide })
    const concrete = new THREE.MeshStandardMaterial({ ...concreteMaps(2), roughness: 1 })
    return { ground, bench, concrete }
  }, [])
}
