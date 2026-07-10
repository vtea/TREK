import { forwardRef, lazy, Suspense } from 'react'
import { useSettingsStore } from '../../store/settingsStore'
import type { GlMapProvider } from '../../components/Map/glProviders'
import type { AtlasMapHandle } from './AtlasMapHandle'
import type { AtlasMapProps } from './atlasMapTypes'
import { AtlasMapLeaflet } from './AtlasMapLeaflet'

const AtlasMapGL = lazy(() => import('./AtlasMapGL').then(m => ({ default: m.AtlasMapGL })))
const AtlasMapAmap = lazy(() => import('./AtlasMapAmap').then(m => ({ default: m.AtlasMapAmap })))

function AtlasMapLoadingFallback() {
  return <div className="w-full h-full bg-[#e5e7eb]" aria-hidden />
}

export const AtlasMapAuto = forwardRef<AtlasMapHandle, AtlasMapProps>(function AtlasMapAuto(props, ref) {
  const isLoaded = useSettingsStore(s => s.isLoaded)
  const provider = useSettingsStore(s => s.settings.map_provider)
  const token = useSettingsStore(s => s.mapCredentials.mapbox_access_token)
  const amapKey = useSettingsStore(s => s.mapCredentials.amap_web_key)

  if (!isLoaded) {
    return <AtlasMapLoadingFallback />
  }

  const glProvider: GlMapProvider | null = provider === 'maplibre-gl' ? 'maplibre-gl'
    : provider === 'mapbox-gl' && token ? 'mapbox-gl'
    : null

  // Without an Amap key, fall back to Leaflet (same as MapViewAuto / JourneyMapAuto).
  const useAmap = provider === 'amap' && !!amapKey

  const activeKey = useAmap ? 'amap'
    : glProvider ? glProvider
    : 'leaflet'

  if (useAmap) {
    return (
      <Suspense fallback={<AtlasMapLoadingFallback />}>
        <AtlasMapAmap key={activeKey} ref={ref} {...props} />
      </Suspense>
    )
  }

  if (glProvider) {
    return (
      <Suspense fallback={<AtlasMapLoadingFallback />}>
        <AtlasMapGL key={activeKey} ref={ref} {...props} glProvider={glProvider} />
      </Suspense>
    )
  }

  // Leaflet is the default path — keep it eager so atlasMapRef is ready for viewport loads.
  return <AtlasMapLeaflet key={activeKey} ref={ref} {...props} />
})
