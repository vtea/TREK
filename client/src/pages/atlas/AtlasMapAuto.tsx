import { forwardRef, lazy, Suspense } from 'react'
import { useSettingsStore } from '../../store/settingsStore'
import type { GlMapProvider } from '../../components/Map/glProviders'
import type { AtlasMapHandle } from './AtlasMapHandle'
import type { AtlasMapProps } from './atlasMapTypes'
import { AtlasMapLeaflet } from './AtlasMapLeaflet'

const AtlasMapGL = lazy(() => import('./AtlasMapGL').then(m => ({ default: m.AtlasMapGL })))
const AtlasMapAmap = lazy(() => import('./AtlasMapAmap').then(m => ({ default: m.AtlasMapAmap })))

export const AtlasMapAuto = forwardRef<AtlasMapHandle, AtlasMapProps>(function AtlasMapAuto(props, ref) {
  const provider = useSettingsStore(s => s.settings.map_provider)
  const token = useSettingsStore(s => s.settings.mapbox_access_token)
  const amapKey = useSettingsStore(s => s.settings.amap_web_key)

  const glProvider: GlMapProvider | null = provider === 'maplibre-gl' ? 'maplibre-gl'
    : provider === 'mapbox-gl' && token ? 'mapbox-gl'
    : null

  const activeKey = provider === 'amap' && amapKey ? 'amap'
    : glProvider ? glProvider
    : 'leaflet'

  if (provider === 'amap' && amapKey) {
    return (
      <Suspense fallback={<AtlasMapLeaflet ref={ref} {...props} />}>
        <AtlasMapAmap key={activeKey} ref={ref} {...props} />
      </Suspense>
    )
  }

  if (glProvider) {
    return (
      <Suspense fallback={<AtlasMapLeaflet ref={ref} {...props} />}>
        <AtlasMapGL key={activeKey} ref={ref} {...props} glProvider={glProvider} />
      </Suspense>
    )
  }

  return <AtlasMapLeaflet key={activeKey} ref={ref} {...props} />
})
