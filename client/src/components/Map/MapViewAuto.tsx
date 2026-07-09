import { lazy, Suspense } from 'react'
import { useSettingsStore } from '../../store/settingsStore'
import { MapView } from './MapView'

// MapLibre/Mapbox pull in a ~230 KB (gzip) GL engine. Lazy-load the GL renderer so
// Leaflet-only installs never download it — it ships only once a GL provider is picked.
const MapViewGL = lazy(() => import('./MapViewGL').then(m => ({ default: m.MapViewGL })))
const MapViewAmap = lazy(() => import('./MapViewAmap').then(m => ({ default: m.MapViewAmap })))

// Lightweight placeholder while a GL/AMap chunk loads. A full Leaflet MapView here
// would start animated fitBounds, then get torn down when the real renderer mounts,
// leaving a dangling zoom callback that crashes on _leaflet_pos.
function MapLoadingFallback() {
  return <div className="w-full h-full bg-[#e5e7eb]" aria-hidden />
}

// Auto-selects the map renderer based on user settings. Keeps the existing
// Leaflet MapView untouched so the Mapbox GL variant can mature iteratively
// behind a toggle. Atlas uses the same provider rules via AtlasMapAuto.
//
// Offline maps: only the Leaflet renderer supports full pre-download (raster
// tiles via sync/tilePrefetcher.ts). GL maps are best-effort offline — their
// vector tiles are cached opportunistically by the Service Worker as you view
// them online (see the GL tile rules in vite.config.js), not prefetched.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function MapViewAuto(props: any) {
  const provider = useSettingsStore(s => s.settings.map_provider)
  const token = useSettingsStore(s => s.settings.mapbox_access_token)
  const amapKey = useSettingsStore(s => s.settings.amap_web_key)
  // Fall back to Leaflet when Mapbox is selected but no token is set,
  // so trip planner never shows an empty map due to a missing token.
  const glProvider = provider === 'maplibre-gl' ? 'maplibre-gl'
    : provider === 'mapbox-gl' && token ? 'mapbox-gl'
    : null
  if (provider === 'amap' && amapKey) {
    return (
      <Suspense fallback={<MapLoadingFallback />}>
        <MapViewAmap {...props} />
      </Suspense>
    )
  }
  if (glProvider) {
    return (
      <Suspense fallback={<MapLoadingFallback />}>
        <MapViewGL {...props} glProvider={glProvider} />
      </Suspense>
    )
  }
  return <MapView {...props} />
}
