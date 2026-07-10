import { forwardRef, lazy, Suspense, useImperativeHandle, useRef } from 'react'
import { useSettingsStore } from '../../store/settingsStore'
import JourneyMap, { type JourneyMapHandle } from './JourneyMap'
import type { JourneyMapGLHandle } from './JourneyMapGL'
import { useMapConfigOverride } from '../Map/mapConfigOverride'

const JourneyMapGL = lazy(() => import('./JourneyMapGL'))
const JourneyMapAmap = lazy(() => import('./JourneyMapAmap'))

export type JourneyMapAutoHandle = JourneyMapHandle

export interface JourneyMapEntry {
  id: string
  lat: number
  lng: number
  title?: string | null
  location_name?: string | null
  mood?: string | null
  entry_date: string
  dayColor?: string
  dayLabel?: number
}

export interface JourneyMapAutoProps {
  entries: JourneyMapEntry[]
  trail?: { lat: number; lng: number }[]
  height?: number
  dark?: boolean
  activeMarkerId?: string | null
  onMarkerClick?: (id: string, type?: string) => void
  fullScreen?: boolean
  paddingBottom?: number
  /** Settings preview only — show Amap empty-state when key missing. */
  showProviderEmptyState?: boolean
}

const JourneyMapAuto = forwardRef<JourneyMapAutoHandle, JourneyMapAutoProps>(function JourneyMapAuto(
  { showProviderEmptyState = false, ...props },
  ref,
) {
  const override = useMapConfigOverride()
  const isLoaded = useSettingsStore(s => s.isLoaded)
  const storeProvider = useSettingsStore(s => s.settings.map_provider)
  const storeToken = useSettingsStore(s => s.mapCredentials.mapbox_access_token)
  const storeAmapKey = useSettingsStore(s => s.mapCredentials.amap_web_key)

  const leafletRef = useRef<JourneyMapHandle>(null)
  const glRef = useRef<JourneyMapGLHandle>(null)
  const amapRef = useRef<JourneyMapHandle>(null)

  const provider = override?.map_provider || storeProvider
  const token = override?.mapbox_access_token || storeToken
  const amapKey = override?.amap_web_key || storeAmapKey

  const useAmap = provider === 'amap' && (!!amapKey || showProviderEmptyState)
  const useGL = !useAmap && (provider === 'maplibre-gl' || (provider === 'mapbox-gl' && !!token))
  const glProvider = provider === 'maplibre-gl' ? 'maplibre-gl' as const : 'mapbox-gl' as const

  useImperativeHandle(ref, () => ({
    highlightMarker: (id) => {
      if (useAmap) amapRef.current?.highlightMarker(id)
      else if (useGL) glRef.current?.highlightMarker(id)
      else leafletRef.current?.highlightMarker(id)
    },
    focusMarker: (id) => {
      if (useAmap) amapRef.current?.focusMarker(id)
      else if (useGL) glRef.current?.focusMarker(id)
      else leafletRef.current?.focusMarker(id)
    },
    invalidateSize: () => {
      if (useAmap) amapRef.current?.invalidateSize()
      else if (useGL) glRef.current?.invalidateSize()
      else leafletRef.current?.invalidateSize()
    },
  }), [useAmap, useGL])

  if (!override && !isLoaded) {
    return <div className="w-full h-full bg-[#e5e7eb]" aria-hidden />
  }

  if (useAmap) {
    return (
      <Suspense fallback={<div className="w-full h-full bg-[#e5e7eb]" aria-hidden />}>
        <JourneyMapAmap ref={amapRef} {...props} />
      </Suspense>
    )
  }

  if (useGL) {
    return (
      <Suspense fallback={<div className="w-full h-full bg-[#e5e7eb]" aria-hidden />}>
        <JourneyMapGL ref={glRef} {...props} glProvider={glProvider} />
      </Suspense>
    )
  }

  return <JourneyMap ref={leafletRef} {...props} />
})

export default JourneyMapAuto
