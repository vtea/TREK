import mapboxgl from 'mapbox-gl'

let configured = false

/** Reduce events.mapbox.com traffic (performance metrics). Billing map-load events still fire. */
export function configureMapboxTelemetry(): void {
  if (configured) return
  configured = true
  try {
    mapboxgl.config.collectResourceTiming = false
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
