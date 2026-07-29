export const DEFAULT_MAP_LAT = 0
export const DEFAULT_MAP_LNG = 0
export const DEFAULT_MAP_ZOOM = 2
export const DEFAULT_MAP_CENTER: [number, number] = [DEFAULT_MAP_LAT, DEFAULT_MAP_LNG]

/** Empty-trip / no-coords camera from saved user settings (falls back to world view). */
export function resolveSettingsMapCamera(settings: {
  default_lat?: unknown
  default_lng?: unknown
  default_zoom?: unknown
}): { center: [number, number]; zoom: number } {
  const lat = Number(settings.default_lat)
  const lng = Number(settings.default_lng)
  const zoom = Number(settings.default_zoom)
  return {
    center: [
      Number.isFinite(lat) ? lat : DEFAULT_MAP_CENTER[0],
      Number.isFinite(lng) ? lng : DEFAULT_MAP_CENTER[1],
    ],
    zoom: Number.isFinite(zoom) && zoom > 0 ? zoom : DEFAULT_MAP_ZOOM,
  }
}

/**
 * When the map has no places to frame, prefer an explicit non-default center/zoom
 * prop (settings preview etc.); otherwise use the user's saved defaults.
 */
export function emptyTripCamera(
  center: [number, number],
  zoom: number,
  settings: { default_lat?: unknown; default_lng?: unknown; default_zoom?: unknown },
): { center: [number, number]; zoom: number } {
  const isDefaultCenter = center[0] === DEFAULT_MAP_CENTER[0] && center[1] === DEFAULT_MAP_CENTER[1]
  const isDefaultZoom = zoom === DEFAULT_MAP_ZOOM
  if (!isDefaultCenter || !isDefaultZoom) {
    return {
      center: isDefaultCenter ? resolveSettingsMapCamera(settings).center : center,
      zoom: isDefaultZoom ? resolveSettingsMapCamera(settings).zoom : zoom,
    }
  }
  return resolveSettingsMapCamera(settings)
}
