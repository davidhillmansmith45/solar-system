/**
 * Real astronomical positions, computed offline (no network) with astronomy-engine (MIT).
 *
 *  - Mercury–Neptune, Earth and Pluto: astronomy-engine's VSOP87 / Pluto models (Pluto: 1700–2200, repeated by its 248-yr cycle outside that).
 *  - The Moon: astronomy-engine's geocentric lunar theory.
 *  - Ceres and Halley's Comet: Keplerian orbital elements from JPL Horizons (osculating, epoch 2026-Dec-10).
 *  - Other moons (Io, Titan, …) keep the app's simple circular-ish model; they are tiny vs. their parent's orbit.
 *
 * All vectors are returned in SCENE axes, in astronomical units:
 *   scene x =  ecliptic X  (toward the March equinox)
 *   scene y =  ecliptic Z  (ecliptic north is "up")
 *   scene z = -ecliptic Y
 * so planets orbit counter-clockwise seen from above, exactly as in the real sky.
 */
import { Body, HelioVector, GeoMoon, MakeTime } from 'astronomy-engine'
import type { BodyDef } from '../data/bodies'
import { orbitalPosition } from './orbit'

export type Vec3 = [number, number, number]

const DEG = Math.PI / 180
const OBLIQUITY = 23.4392911 * DEG // J2000 mean obliquity
const COS_OBL = Math.cos(OBLIQUITY)
const SIN_OBL = Math.sin(OBLIQUITY)

const JD_UNIX_EPOCH = 2440587.5
const MS_PER_DAY = 86_400_000
/** Keep Date arithmetic inside the valid JS range even when time runs at 100 years per second. */
const MAX_MS = 8.6e15

const ASTRONOMY_BODIES: Record<string, Body> = {
  mercury: Body.Mercury,
  venus: Body.Venus,
  earth: Body.Earth,
  mars: Body.Mars,
  jupiter: Body.Jupiter,
  saturn: Body.Saturn,
  uranus: Body.Uranus,
  neptune: Body.Neptune,
  pluto: Body.Pluto,
}

interface KeplerElements {
  epochJD: number
  a: number
  e: number
  iDeg: number
  nodeDeg: number
  argPeriDeg: number
  meanAnomalyDeg: number
  meanMotionDegPerDay: number
}

/** JPL Horizons osculating elements, ecliptic J2000, epoch JD 2461384.5 (2026-Dec-10 TDB). */
const KEPLER: Record<string, KeplerElements> = {
  ceres: {
    epochJD: 2461384.5,
    a: 2.766520438218819,
    e: 0.07987114945901601,
    iDeg: 10.58643159669694,
    nodeDeg: 80.2478449516084,
    argPeriDeg: 73.08933019658777,
    meanAnomalyDeg: 314.0547932383896,
    meanMotionDegPerDay: 0.2141920016541946,
  },
  halley: {
    epochJD: 2461384.5,
    a: 17.8597378695514,
    e: 0.9680432719432894,
    iDeg: 162.1982082600031,
    nodeDeg: 59.21095731941761,
    argPeriDeg: 112.1121376125414,
    meanAnomalyDeg: 194.770185849046,
    meanMotionDegPerDay: 0.01305844467228479,
  },
}

/**
 * Pluto's engine model is only valid (and fast) for 1700–2200. Outside that window we reuse the same
 * point of Pluto's 248-year cycle (the orbit repeats to ~0.05 AU per revolution thanks to its 3:2
 * resonance with Neptune), which keeps it accurate-looking and smooth at 100 years per second.
 */
const PLUTO_PERIOD_MS = 90560 * 86_400_000
const PLUTO_FOLD_CENTER_MS = Date.UTC(1950, 0, 1)
const PLUTO_ENGINE_MIN_MS = Date.UTC(1700, 0, 1)
const PLUTO_ENGINE_MAX_MS = Date.UTC(2200, 0, 1)

function eclipticToScene(x: number, y: number, z: number): Vec3 {
  return [x, z, -y]
}

/** Equatorial J2000 → ecliptic J2000 → scene axes. */
function equatorialToScene(x: number, y: number, z: number): Vec3 {
  const ye = y * COS_OBL + z * SIN_OBL
  const ze = -y * SIN_OBL + z * COS_OBL
  return eclipticToScene(x, ye, ze)
}

function solveKepler(M: number, e: number): number {
  // Newton iteration; start at π for very eccentric orbits (Halley, e≈0.97)
  let E = e > 0.8 ? Math.PI : M
  for (let i = 0; i < 30; i++) {
    const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E))
    E -= d
    if (Math.abs(d) < 1e-12) break
  }
  return E
}

function perifocalToScene(el: KeplerElements, E: number): Vec3 {
  const xp = el.a * (Math.cos(E) - el.e)
  const yp = el.a * Math.sqrt(1 - el.e * el.e) * Math.sin(E)
  const w = el.argPeriDeg * DEG
  const O = el.nodeDeg * DEG
  const i = el.iDeg * DEG
  const cw = Math.cos(w), sw = Math.sin(w)
  const cO = Math.cos(O), sO = Math.sin(O)
  const ci = Math.cos(i), si = Math.sin(i)
  const x = (cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp
  const y = (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp
  const z = sw * si * xp + cw * si * yp
  return eclipticToScene(x, y, z)
}

function keplerPosition(el: KeplerElements, ms: number): Vec3 {
  const jd = ms / MS_PER_DAY + JD_UNIX_EPOCH
  const M = (el.meanAnomalyDeg + el.meanMotionDegPerDay * (jd - el.epochJD)) * DEG
  const Mn = ((M % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  return perifocalToScene(el, solveKepler(Mn, el.e))
}

/** Uncached heliocentric (or Earth-centred, for the Moon) real position in scene axes, AU. */
function computeRealLocalAU(body: BodyDef, ms: number): Vec3 | null {
  const astro = ASTRONOMY_BODIES[body.id]
  if (astro !== undefined) {
    let t = ms
    if (body.id === 'pluto' && (t < PLUTO_ENGINE_MIN_MS || t > PLUTO_ENGINE_MAX_MS)) {
      t -= Math.round((t - PLUTO_FOLD_CENTER_MS) / PLUTO_PERIOD_MS) * PLUTO_PERIOD_MS
    }
    const v = HelioVector(astro, MakeTime(new Date(t)))
    return equatorialToScene(v.x, v.y, v.z)
  }
  if (body.id === 'moon') {
    const v = GeoMoon(MakeTime(new Date(ms)))
    return equatorialToScene(v.x, v.y, v.z)
  }
  const kep = KEPLER[body.id]
  if (kep) return keplerPosition(kep, ms)
  return null
}

/** True when this body's position comes from the real ephemeris (otherwise the simple model is used). */
export function hasRealEphemeris(body: BodyDef): boolean {
  return body.id in ASTRONOMY_BODIES || body.id === 'moon' || body.id in KEPLER
}

// ---- Per-timestamp cache: every body, the BottomSheet and the distance readout share one computation per frame.
let cacheMs = Number.NaN
const cache = new Map<string, Vec3 | null>()

/**
 * Real position of `body` relative to its parent (Sun for planets/dwarfs/comets, Earth for the Moon),
 * in scene axes and AU. Returns null for bodies that still use the simple built-in moon model.
 */
export function realLocalAU(body: BodyDef, simTimeMs: number): Vec3 | null {
  const ms = Math.max(-MAX_MS, Math.min(MAX_MS, simTimeMs))
  if (ms !== cacheMs) {
    cacheMs = ms
    cache.clear()
  }
  const hit = cache.get(body.id)
  if (hit !== undefined) return hit
  const v = computeRealLocalAU(body, ms)
  cache.set(body.id, v)
  return v
}

/**
 * Position inside the scene for a body whose orbit is drawn with radius `aScene`:
 * the real direction, with the real distance scaled by aScene / (body's real mean distance).
 * This keeps each planet at its real ecliptic longitude/latitude while the app's compact and
 * theatre layouts keep their existing spacing.
 */
export function scenePositionFromEphemeris(
  body: BodyDef,
  simTimeMs: number,
  aScene: number,
  out: Vec3,
): boolean {
  const p = realLocalAU(body, simTimeMs)
  if (!p) return false
  const k = aScene / body.au
  out[0] = p[0] * k
  out[1] = p[1] * k
  out[2] = p[2] * k
  return true
}

// ---- Orbit paths (for the drawn rings) ----

const pathCache = new Map<string, Vec3[]>()

/** One full revolution of a real orbit as points in AU (scene axes, relative to the Sun). */
export function realOrbitPathAU(body: BodyDef, samples = 192): Vec3[] | null {
  if (!(body.id in ASTRONOMY_BODIES) && !(body.id in KEPLER)) return null
  const cached = pathCache.get(body.id)
  if (cached) return cached
  const pts: Vec3[] = []
  const kep = KEPLER[body.id]
  if (kep) {
    const n = body.id === 'halley' ? 360 : samples
    for (let k = 0; k <= n; k++) pts.push(perifocalToScene(kep, (k / n) * Math.PI * 2))
  } else {
    // Sample the real planet over one period centred on today, so the ring passes through its real path
    const period = Math.abs(body.period) * MS_PER_DAY
    const t0 = Date.now() - period / 2
    for (let k = 0; k < samples; k++) {
      const p = computeRealLocalAU(body, t0 + (k / samples) * period)
      if (p) pts.push(p)
    }
    pts.push(pts[0]) // close the loop
  }
  pathCache.set(body.id, pts)
  return pts
}

// ---- Heliocentric positions (for distances) ----

/**
 * Real position of any body relative to the Sun, in scene axes, AU.
 * Bodies without a real ephemeris (e.g. Jupiter's moons) sit at their parent plus the simple local offset.
 */
export function heliocentricRealAU(bodyById: Record<string, BodyDef>, body: BodyDef, simTimeMs: number): Vec3 {
  if (!body.parent) return [0, 0, 0]
  const parent = bodyById[body.parent]
  const parentPos = parent ? heliocentricRealAU(bodyById, parent, simTimeMs) : ([0, 0, 0] as Vec3)
  const local =
    realLocalAU(body, simTimeMs) ??
    orbitalPosition(simTimeMs, body.au, body.period, body.eccentricity, body.phase ?? 0, body.inclination ?? 0)
  return [parentPos[0] + local[0], parentPos[1] + local[1], parentPos[2] + local[2]]
}
