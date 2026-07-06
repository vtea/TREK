import type { CompassMap } from './MapCompassPill'

/** Minimal AMap map surface needed for compass control. */
export interface AMapCompassSource {
  getRotation?: () => number
  setRotation?: (rotation: number, immediately?: boolean, duration?: number) => void
  setPitch?: (pitch: number, immediately?: boolean, duration?: number) => void
  on: (event: string, handler: () => void) => unknown
  off: (event: string, handler: () => void) => unknown
}

/** Wrap a native AMap instance as the CompassMap interface MapCompassPill expects. */
export function toCompassMap(map: AMapCompassSource): CompassMap {
  return {
    getBearing: () => map.getRotation?.() ?? 0,
    on: (type, listener) => {
      if (type === 'rotate') map.on('rotateend', listener)
      return map
    },
    off: (type, listener) => {
      if (type === 'rotate') map.off('rotateend', listener)
      return map
    },
    easeTo: ({ bearing, pitch, duration }) => {
      map.setRotation?.(bearing, false, duration)
      map.setPitch?.(pitch, false, duration)
    },
  }
}
