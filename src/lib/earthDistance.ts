import { BODY_BY_ID, type BodyDef } from '../data/bodies'
import { heliocentricRealAU } from './ephemeris'

/** Conversion factors requested for the "miles from Earth" readout. */
export const MILES_PER_AU = 92_955_807
export const MILES_PER_KM = 0.621371

/** Straight-line distance from Earth to the body at the simulated time, in miles (real ephemeris). */
export function distanceFromEarthMiles(body: BodyDef, simTimeMs: number): number {
  const earth = BODY_BY_ID['earth']
  const a = heliocentricRealAU(BODY_BY_ID, body, simTimeMs)
  const e = heliocentricRealAU(BODY_BY_ID, earth, simTimeMs)
  const dAU = Math.hypot(a[0] - e[0], a[1] - e[1], a[2] - e[2])
  return dAU * MILES_PER_AU
}

function trimZeros(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s
}

/**
 * Readable miles. Big distances are rounded coarsely so the readout stays steady
 * while simulated time runs fast; the Moon keeps full miles.
 */
export function formatMiles(miles: number): string {
  if (miles >= 1_000_000_000) {
    return `${trimZeros((miles / 1_000_000_000).toFixed(2))} billion mi`
  }
  if (miles >= 100_000_000) {
    return `${Math.round(miles / 1_000_000).toLocaleString('en-US')} million mi`
  }
  if (miles >= 1_000_000) {
    return `${trimZeros((miles / 1_000_000).toFixed(1))} million mi`
  }
  return `${(Math.round(miles / 100) * 100).toLocaleString('en-US')} mi`
}
