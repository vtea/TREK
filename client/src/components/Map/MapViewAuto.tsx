import { lazy, Suspense } from 'react'
import { useSettingsStore } from '../../store/settingsStore'
import { MapView } from './MapView'
import { useMapConfigOverride } from './mapConfigOverride'

const MapViewGL = lazy(() => import('./MapViewGL').then(m => ({ default: m.MapViewGL })))
const MapViewAmap = lazy(() => import('./MapViewAmap').then(m => ({ default: m.MapViewAmap })))

function MapLoadingFallback() {
  return <div className="w-full h-full bg-[#e5e7eb]" aria-hidden />
}

export type MapViewAutoProps = {
  /** When true and Amap is selected without a key, mount Amap empty-state (Settings preview). */
  showProviderEmptyState?: boolean
  publicMode?: boolean
  tileUrl?: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any
}

// Auto-selects the map renderer based on user settings (or public mapConfig override).
// Offline maps: only Leaflet supports full pre-download (tilePrefetcher.ts).
// Without an Amap key, fall back to Leaflet unless showProviderEmptyState is set
// (Settings preview). Public/share pages must never show a configure-key empty state.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function MapViewAuto({ showProviderEmptyState = false, ...props }: any) {
  const override = useMapConfigOverride()
  const isLoaded = useSettingsStore(s => s.isLoaded)
  const storeProvider = useSettingsStore(s => s.settings.map_provider)
  const storeToken = useSettingsStore(s => s.mapCredentials.mapbox_access_token)
  const storeAmapKey = useSettingsStore(s => s.mapCredentials.amap_web_key)
  const storeTileUrl = useSettingsStore(s => s.settings.map_tile_url)

  // Public override pages don't wait on the authenticated settings load.
  if (!override && !isLoaded) {
    return <MapLoadingFallback />
  }

  const provider = override?.map_provider || storeProvider
  const token = override?.mapbox_access_token || storeToken
  const amapKey = override?.amap_web_key || storeAmapKey
  const tileUrl = props.tileUrl
    || override?.map_tile_url
    || storeTileUrl
    || 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'

  const glProvider = provider === 'maplibre-gl' ? 'maplibre-gl'
    : provider === 'mapbox-gl' && token ? 'mapbox-gl'
    : null

  const useAmap = provider === 'amap' && (!!amapKey || showProviderEmptyState)

  if (useAmap) {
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
  // Mapbox/Amap selected but no token/key → Leaflet.
  return <MapView {...props} tileUrl={tileUrl} />
}
