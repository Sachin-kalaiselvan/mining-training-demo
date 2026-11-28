import * as THREE from 'three'

// small procedural texture kit. everything is generated on the client so
// there are no image downloads and the look stays consistent

function hash(x: number, y: number, seed: number) {
  let h = x * 374761393 + y * 668265263 + seed * 1442695041
  h = (h ^ (h >>> 13)) * 1274126177
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

function smooth(t: number) {
  return t * t * (3 - 2 * t)
}

// tileable value noise
function noise(x: number, y: number, period: number, seed: number) {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = smooth(x - xi)
  const yf = smooth(y - yi)
  const w = (v: number) => ((v % period) + period) % period
  const a = hash(w(xi), w(yi), seed)
  const b = hash(w(xi + 1), w(yi), seed)
  const c = hash(w(xi), w(yi + 1), seed)
  const d = hash(w(xi + 1), w(yi + 1), seed)
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf
}

export function fbm(u: number, v: number, base: number, octaves: number, seed: number) {
  let sum = 0
  let amp = 0.5
  let f = base
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(u * f, v * f, f, seed + i * 17)
    f *= 2
    amp *= 0.5
  }
  return sum
}

type PixelFn = (u: number, v: number) => [number, number, number]

function makeCanvas(size: number, fn: PixelFn) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = fn(x / size, y / size)
      const i = (y * size + x) * 4
      img.data[i] = r
      img.data[i + 1] = g
      img.data[i + 2] = b
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  return c
}

const cache = new Map<string, THREE.Texture>()

function tex(key: string, size: number, fn: PixelFn, srgb: boolean, repeat = 1) {
  const k = `${key}:${repeat}`
  const hit = cache.get(k)
  if (hit) return hit
  const t = new THREE.CanvasTexture(makeCanvas(size, fn))
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(repeat, repeat)
  t.anisotropy = 8
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  cache.set(k, t)
  return t
}

const clamp = (v: number) => Math.max(0, Math.min(255, v))

// canvas pixels are srgb, so take the hex as is (THREE.Color would hand back linear values)
function hexRgb(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

// worn industrial paint: base colour, dust build up low down, chips showing bare metal
export function paintMaps(hex: string, wear = 0.5, seed = 1, repeat = 1) {
  const [r, g, b] = hexRgb(hex)
  const chips = (u: number, v: number) => fbm(u, v, 8, 4, seed + 3)
  const dirt = (u: number, v: number) => fbm(u, v, 3, 5, seed)
  const map = tex(`paint-${hex}-${wear}-${seed}`, 512, (u, v) => {
    const d = dirt(u, v)
    const ch = chips(u, v)
    const streak = fbm(u * 6, v * 0.4, 2, 3, seed + 9)
    let k = 0.86 + d * 0.18 - streak * 0.04 * wear
    if (ch > 0.8 - wear * 0.05) {
      // bare steel showing through
      const s = 90 + d * 50
      return [s, s * 0.97, s * 0.93]
    }
    const dust = Math.max(0, d - 0.55) * wear * 1.1
    k = Math.max(0.4, k)
    return [
      clamp(r * k * (1 - dust) + 150 * dust),
      clamp(g * k * (1 - dust) + 128 * dust),
      clamp(b * k * (1 - dust) + 100 * dust),
    ]
  }, true, repeat)
  const rough = tex(`paintR-${wear}-${seed}`, 512, (u, v) => {
    const ch = chips(u, v)
    const d = dirt(u, v)
    const val = ch > 0.8 - wear * 0.05 ? 110 : 120 + d * 90 * wear + 40
    return [val, val, val]
  }, false, repeat)
  const metal = tex(`paintM-${wear}-${seed}`, 512, (u, v) => {
    const val = chips(u, v) > 0.8 - wear * 0.05 ? 230 : 0
    return [val, val, val]
  }, false, repeat)
  return { map, roughnessMap: rough, metalnessMap: metal }
}

export function rubberMaps(repeat = 1) {
  const map = tex('rubber', 256, (u, v) => {
    const n = fbm(u, v, 16, 3, 4)
    const k = 22 + n * 18
    return [k, k, k + 2]
  }, true, repeat)
  const rough = tex('rubberR', 256, (u, v) => {
    const n = fbm(u, v, 8, 3, 5)
    const k = 200 + n * 50
    return [k, k, k]
  }, false, repeat)
  return { map, roughnessMap: rough }
}

// rock face. bump comes from the same noise so light catches the ridges
export function rockMaps(repeat = 1, tint = '#6b6157') {
  const [r, g, b] = hexRgb(tint)
  const h = (u: number, v: number) => {
    const ridge = 1 - Math.abs(fbm(u, v, 4, 5, 31) * 2 - 1)
    return ridge * 0.6 + fbm(u, v, 16, 3, 7) * 0.4
  }
  const map = tex(`rock-${tint}`, 512, (u, v) => {
    const hv = h(u, v)
    const vein = fbm(u * 0.5, v * 2, 3, 4, 77)
    const k = 0.55 + hv * 0.6
    const ore = vein > 0.62 ? 1 : 0
    return [clamp(r * k + ore * 20), clamp(g * k + ore * 12), clamp(b * k - ore * 6)]
  }, true, repeat)
  const bump = tex('rockB', 512, (u, v) => {
    const k = h(u, v) * 255
    return [k, k, k]
  }, false, repeat)
  const rough = tex('rockR', 256, (u, v) => {
    const k = 200 + fbm(u, v, 8, 3, 12) * 55
    return [k, k, k]
  }, false, repeat)
  return { map, bumpMap: bump, roughnessMap: rough }
}

export function concreteMaps(repeat = 1, tint = '#8a8781') {
  const [r, g, b] = hexRgb(tint)
  const map = tex(`concrete-${tint}`, 512, (u, v) => {
    const n = fbm(u, v, 6, 6, 50)
    const stain = fbm(u, v, 2, 3, 51)
    const pit = hash(Math.floor(u * 512), Math.floor(v * 512), 52) > 0.985 ? 0.7 : 1
    const k = (0.7 + n * 0.45 - Math.max(0, stain - 0.55) * 0.6) * pit
    return [clamp(r * k), clamp(g * k), clamp(b * k)]
  }, true, repeat)
  const rough = tex('concreteR', 256, (u, v) => {
    const k = 210 + fbm(u, v, 8, 3, 53) * 45
    return [k, k, k]
  }, false, repeat)
  return { map, roughnessMap: rough }
}

// gravel / haul road
export function groundMaps(repeat = 1) {
  const map = tex('ground', 512, (u, v) => {
    const n = fbm(u, v, 5, 6, 90)
    const grit = hash(Math.floor(u * 512), Math.floor(v * 512), 91)
    const rut = Math.pow(Math.abs(Math.sin(u * Math.PI * 4 + fbm(u, v, 2, 2, 92) * 2)), 12) * 0.12
    const k = 0.62 + n * 0.4 + (grit - 0.5) * 0.18 - rut
    return [clamp(150 * k), clamp(122 * k), clamp(92 * k)]
  }, true, repeat)
  const bump = tex('groundB', 512, (u, v) => {
    const k = (fbm(u, v, 12, 4, 93) * 0.7 + hash(Math.floor(u * 512), Math.floor(v * 512), 91) * 0.3) * 255
    return [k, k, k]
  }, false, repeat)
  return { map, bumpMap: bump }
}

// brushed / machined metal
export function steelMaps(repeat = 1) {
  const map = tex('steel', 256, (u, v) => {
    const n = fbm(u * 0.2, v * 12, 4, 3, 60)
    const k = 150 + n * 50
    return [k, k, k + 4]
  }, true, repeat)
  const rough = tex('steelR', 256, (u, v) => {
    const n = fbm(u * 0.2, v * 12, 4, 3, 61)
    const k = 70 + n * 70
    return [k, k, k]
  }, false, repeat)
  return { map, roughnessMap: rough }
}

// diagonal hazard stripes, used on bumpers and the stop line
export function hazardMap(repeat = 1) {
  return tex('hazard', 256, (u, v) => {
    const s = Math.floor((u + v) * 8) % 2 === 0
    const n = fbm(u, v, 6, 3, 70)
    const k = 0.8 + n * 0.25
    return s ? [clamp(235 * k), clamp(180 * k), clamp(20 * k)] : [clamp(30 * k), clamp(30 * k), clamp(30 * k)]
  }, true, repeat)
}

// retro-reflective chevron tape for the escape route signs
export function reflectiveMap() {
  return tex('reflective', 128, (u, v) => {
    const s = Math.floor((u * 2 + Math.abs(v - 0.5) * 2) * 3) % 2 === 0
    return s ? [240, 240, 235] : [36, 130, 70]
  }, true, 1)
}
