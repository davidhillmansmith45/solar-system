import { useSyncExternalStore, useCallback } from 'react'
import { BODY_BY_ID } from '../data/bodies'

export type TimeScaleId = '1day' | '1week' | '1month' | '1year' | '10year' | '100year'

export const TIME_SCALES: { id: TimeScaleId; label: string; daysPerSec: number }[] = [
  { id: '1day', label: '1 day', daysPerSec: 1 },
  { id: '1week', label: '1 week', daysPerSec: 7 },
  { id: '1month', label: '1 month', daysPerSec: 30 },
  { id: '1year', label: '1 year', daysPerSec: 365.25 },
  { id: '10year', label: '10 yr', daysPerSec: 3652.5 },
  { id: '100year', label: '100 yr', daysPerSec: 36525 },
]

/** focusRequest id meaning "return to the default overview camera". */
export const OVERVIEW_FOCUS_ID = '__overview__'

const BODY_PARENT: Record<string, string | null | undefined> = Object.fromEntries(
  Object.values(BODY_BY_ID).map((b) => [b.id, b.parent]),
)

const PREFS_KEY = 'solar-observatory-prefs'
const TIP_KEY = 'solar-observatory-tip-seen'

interface Prefs {
  showOrbits: boolean
  showLabels: boolean
  showMoons: boolean
  compact: boolean
}

function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) {
      const p = JSON.parse(raw) as Partial<Prefs>
      return {
        showOrbits: p.showOrbits ?? true,
        showLabels: p.showLabels ?? true,
        showMoons: p.showMoons ?? true,
        compact: p.compact ?? true,
      }
    }
  } catch {
    /* ignore */
  }
  return { showOrbits: true, showLabels: true, showMoons: true, compact: true }
}

function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p))
  } catch {
    /* ignore */
  }
}

export function tipSeen(): boolean {
  try {
    return localStorage.getItem(TIP_KEY) === '1'
  } catch {
    return false
  }
}

export function markTipSeen() {
  try {
    localStorage.setItem(TIP_KEY, '1')
  } catch {
    /* ignore */
  }
}

/** Always real today at midnight local — never far-future. */
export function todayDate(): Date {
  const d = new Date()
  d.setHours(12, 0, 0, 0)
  return d
}

interface State {
  entered: boolean
  selectedId: string | null
  sheetExpanded: boolean
  paused: boolean
  timeScale: TimeScaleId
  /** Simulation date (ms since epoch). In live mode this is the device's current real date/time. */
  simTimeMs: number
  /** Live mode: simulated date follows the real clock at 1 sec per sec, so positions match the sky right now */
  live: boolean
  showOrbits: boolean
  showLabels: boolean
  showMoons: boolean
  /** Theatre/compact: compact DEFAULT on (true = compact) */
  compact: boolean
  settingsOpen: boolean
  tourActive: boolean
  tourIndex: number
  showTip: boolean
  focusRequest: { id: string; token: number } | null
}

const prefs = loadPrefs()

let state: State = {
  entered: false,
  selectedId: null,
  sheetExpanded: false,
  paused: false,
  timeScale: '1month',
  // App opens LIVE: the real current date/time at real-time speed
  simTimeMs: Date.now(),
  live: true,
  showOrbits: prefs.showOrbits,
  showLabels: prefs.showLabels,
  showMoons: prefs.showMoons,
  compact: prefs.compact,
  settingsOpen: false,
  tourActive: false,
  tourIndex: 0,
  showTip: false,
  focusRequest: null,
}

const listeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

function set(partial: Partial<State>) {
  state = { ...state, ...partial }
  emit()
}

function persistVisualPrefs() {
  savePrefs({
    showOrbits: state.showOrbits,
    showLabels: state.showLabels,
    showMoons: state.showMoons,
    compact: state.compact,
  })
}

export const observatory = {
  get: () => state,
  subscribe(cb: () => void) {
    listeners.add(cb)
    return () => listeners.delete(cb)
  },
  enter(startTour = false) {
    set({
      entered: true,
      showTip: !tipSeen(),
      ...(startTour
        ? { tourActive: true, tourIndex: 0 }
        : {}),
    })
    if (startTour) {
      observatory.focusBody('sun')
      set({ selectedId: 'sun', sheetExpanded: true })
    }
  },
  select(id: string | null) {
    set({
      selectedId: id,
      sheetExpanded: id !== null,
      settingsOpen: false,
    })
    if (id) observatory.focusBody(id)
  },
  setSheetExpanded(v: boolean) {
    set({ sheetExpanded: v })
  },
  togglePaused() {
    // Pausing freezes the date, so it leaves live mode
    set({ paused: !state.paused, live: false })
  },
  setPaused(v: boolean) {
    set({ paused: v, ...(v ? { live: false } : {}) })
  },
  setTimeScale(id: TimeScaleId) {
    // Choosing a speed leaves live mode (the date continues from where it was)
    set({ timeScale: id, live: false })
  },
  /** Jump to the device's current real date/time and follow the real clock (1 sec per sec). */
  goLive() {
    set({ live: true, paused: false, simTimeMs: Date.now(), settingsOpen: false })
  },
  advanceSim(deltaMs: number) {
    if (state.live) {
      set({ simTimeMs: Date.now() })
      return
    }
    if (state.paused || deltaMs === 0) return
    const scale = TIME_SCALES.find((t) => t.id === state.timeScale)!
    const days = (deltaMs / 1000) * scale.daysPerSec
    set({ simTimeMs: state.simTimeMs + days * 86_400_000 })
  },
  resetToToday() {
    observatory.goLive()
  },
  toggleOrbits() {
    set({ showOrbits: !state.showOrbits })
    persistVisualPrefs()
  },
  toggleLabels() {
    set({ showLabels: !state.showLabels })
    persistVisualPrefs()
  },
  toggleMoons() {
    set({ showMoons: !state.showMoons })
    persistVisualPrefs()
  },
  toggleCompact() {
    set({ compact: !state.compact })
    persistVisualPrefs()
  },
  setSettingsOpen(v: boolean) {
    set({ settingsOpen: v })
  },
  startTour() {
    set({
      tourActive: true,
      tourIndex: 0,
      settingsOpen: false,
      entered: true,
      selectedId: 'sun',
      sheetExpanded: true,
    })
    observatory.focusBody('sun')
  },
  nextTourStop(stops: readonly string[]) {
    const next = state.tourIndex + 1
    if (next >= stops.length) {
      set({ tourActive: false, tourIndex: 0 })
      return
    }
    const id = stops[next]
    set({ tourIndex: next, selectedId: id, sheetExpanded: true })
    observatory.focusBody(id)
  },
  endTour() {
    set({ tourActive: false })
  },
  dismissTip() {
    markTipSeen()
    set({ showTip: false })
  },
  focusBody(id: string) {
    set({
      focusRequest: { id, token: (state.focusRequest?.token ?? 0) + 1 },
    })
  },
  /** Pull the camera back to the default overview of the whole system. */
  resetView() {
    set({
      focusRequest: { id: OVERVIEW_FOCUS_ID, token: (state.focusRequest?.token ?? 0) + 1 },
    })
  },
  /** Leave the system view and return to the intro splash. */
  exitToIntro() {
    set({
      entered: false,
      selectedId: null,
      sheetExpanded: false,
      settingsOpen: false,
      tourActive: false,
      tourIndex: 0,
      showTip: false,
    })
    observatory.resetView()
  },
  /**
   * Android hardware/gesture Back: walk back through the UI one step at a time.
   * Returns true if something was closed/left, false when already at the top level (intro),
   * in which case the caller should exit the app.
   */
  handleBack(): boolean {
    if (state.settingsOpen) {
      set({ settingsOpen: false })
      return true
    }
    if (state.showTip) {
      observatory.dismissTip()
      return true
    }
    if (state.tourActive) {
      // Leaving the tour also closes the stop's detail card and returns to the overview.
      set({ tourActive: false, tourIndex: 0, selectedId: null, sheetExpanded: false })
      observatory.resetView()
      return true
    }
    if (state.selectedId) {
      // A moon's card steps back to its parent planet's card first.
      const parent = BODY_PARENT[state.selectedId]
      if (parent && parent !== 'sun') {
        observatory.select(parent)
        return true
      }
      set({ selectedId: null, sheetExpanded: false })
      observatory.resetView()
      return true
    }
    if (state.entered) {
      observatory.exitToIntro()
      return true
    }
    return false
  },
}

export function useObservatory() {
  return useSyncExternalStore(observatory.subscribe, observatory.get, observatory.get)
}

export function useObservatoryActions() {
  return observatory
}

/** Date and clock time in the device's local zone, e.g. "Dec 10, 2026, 11:42:07 AM". */
export function formatSimDateTime(ms: number): string {
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  })
}

/** Short form for tight spaces, e.g. "Dec 10, 11:42:07 AM". */
export function formatSimDateTimeShort(ms: number): string {
  return new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function formatSimDate(ms: number): string {
  const d = new Date(ms)
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function useAction<T extends (...args: never[]) => void>(fn: T): T {
  return useCallback(fn, [fn]) as T
}
