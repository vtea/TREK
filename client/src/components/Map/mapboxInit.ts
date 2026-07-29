import mapboxgl from 'mapbox-gl'

let configured = false

/** Reduce events.mapbox.com traffic (performance metrics). Billing map-load events still fire. */
export function configureMapboxTelemetry(): void {
  if (configured) return
  configured = true
  try {
    // mapbox-gl Config typings omit this flag on some versions
    ;(mapboxgl.config as { collectResourceTiming?: boolean }).collectResourceTiming = false
  } catch { /* noop */ }
}

/** Merge Mapbox-only options that trim telemetry; MapLibre maps pass through unchanged. */
export function withMapboxTelemetryOptions<T extends Record<string, unknown>>(
  options: T,
  isMapLibre: boolean,
): T {
  if (isMapLibre) return options
  configureMapboxTelemetry()
  return { ...options, performanceMetricsCollection: false }
}

/** Returns null when WebGL is unavailable instead of throwing (Map._setupPainter). */
let webglAvailable: boolean | null = null

export function isWebGlAvailable(): boolean {
  if (webglAvailable !== null) return webglAvailable
  try {
    const canvas = document.createElement('canvas')
    webglAvailable = !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    webglAvailable = false
  }
  return webglAvailable
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function createGlMap(gl: any, options: Record<string, unknown>): any | null {
  if (!isWebGlAvailable()) return null
  try {
    return new gl.Map(options)
  } catch (err) {
    console.warn('[createGlMap] WebGL/map init failed:', err)
    return null
  }
}
