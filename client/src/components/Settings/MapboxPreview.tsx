import { useEffect, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import maplibregl from 'maplibre-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import { isStandardFamily, supportsCustom3d, addCustom3dBuildings, addTerrainAndSky } from '../Map/mapboxSetup'
import { MAPBOX_DEFAULT_STYLE, normalizeStyleForProvider, type GlMapProvider } from '../Map/glProviders'
import { createGlMap, isWebGlAvailable, withMapboxTelemetryOptions } from '../Map/mapboxInit'
import { MapView } from '../Map/MapView'
import { useSettingsStore } from '../../store/settingsStore'
import { useTranslation } from '../../i18n'

interface Props {
  provider?: GlMapProvider
  token?: string
  style: string
  lat: number
  lng: number
  zoom: number
  enable3d: boolean
  quality?: boolean
  onClick?: (latlng: { lat: number; lng: number }) => void
}

export default function GlMapPreview({ provider = 'mapbox-gl', token = '', style, lat, lng, zoom, enable3d, quality = false, onClick }: Props) {
  const { t } = useTranslation()
  const tileUrl = useSettingsStore(s => s.settings.map_tile_url || '')
  const [webglFailed, setWebglFailed] = useState(() => !isWebGlAvailable())
  const containerRef = useRef<HTMLDivElement>(null)
  const mountGenRef = useRef(0)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any | null>(null)
  const onClickRef = useRef(onClick)
  onClickRef.current = onClick
  const latRef = useRef(lat)
  const lngRef = useRef(lng)
  const zoomRef = useRef(zoom)
  latRef.current = lat
  lngRef.current = lng
  zoomRef.current = zoom
  const isMapLibre = provider === 'maplibre-gl'
  const gl = (isMapLibre ? maplibregl : mapboxgl) as any
  const glStyle = normalizeStyleForProvider(provider, style)
  const enableMapbox3d = !isMapLibre && enable3d

  useEffect(() => {
    if (!containerRef.current || (!isMapLibre && !token)) return
    if (!isWebGlAvailable()) {
      setWebglFailed(true)
      return
    }

    let cancelled = false
    const gen = ++mountGenRef.current
    setWebglFailed(false)
    if (!isMapLibre) mapboxgl.accessToken = token

    const initTimer = window.setTimeout(() => {
      if (cancelled || gen !== mountGenRef.current || !containerRef.current) return

      const mapOptions: Record<string, unknown> = withMapboxTelemetryOptions({
        container: containerRef.current,
        style: glStyle,
        center: [lngRef.current, latRef.current],
        zoom: zoomRef.current,
        pitch: enableMapbox3d ? 45 : 0,
        attributionControl: true,
        antialias: quality,
      }, isMapLibre)
      if (!isMapLibre) mapOptions.projection = quality ? 'globe' : 'mercator'
      // MapLibre 5's around-center mouse rotate ping-pongs near mid-screen (#1545)
      // — see MapViewGL. Keep the plain dx-based rotate everywhere.
      if (isMapLibre) mapOptions.aroundCenter = false

      const map = createGlMap(gl, mapOptions)
      if (!map) {
        if (gen === mountGenRef.current) setWebglFailed(true)
        return
      }
      mapRef.current = map

      map.on('load', () => {
        if (gen !== mountGenRef.current || mapRef.current !== map) return
        if (enableMapbox3d) {
          if (!isStandardFamily(glStyle)) addTerrainAndSky(map)
          if (supportsCustom3d(glStyle)) {
            const dark = document.documentElement.classList.contains('dark')
            addCustom3dBuildings(map, dark)
          }
        }
        if (glStyle === MAPBOX_DEFAULT_STYLE) {
          try { map.setTerrain(null) } catch { /* noop */ }
        }
      })

      map.on('click', (e: { lngLat: { lat: number; lng: number } }) => {
        onClickRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng })
      })
    }, 0)

    return () => {
      cancelled = true
      window.clearTimeout(initTimer)
      try { mapRef.current?.remove() } catch { /* noop */ }
      mapRef.current = null
    }
  }, [provider, token, glStyle, enableMapbox3d, quality, isMapLibre, gl])

  // Recenter without rebuilding the map when lat/lng/zoom change externally
  useEffect(() => {
    if (!mapRef.current) return
    try { mapRef.current.jumpTo({ center: [lng, lat], zoom }) } catch { /* noop */ }
  }, [lat, lng, zoom])

  if (!isMapLibre && !token) {
    return (
      <div className="flex items-center justify-center h-full bg-slate-100 dark:bg-slate-800 text-xs text-slate-500 rounded-lg border border-slate-200 dark:border-slate-700">
        {t('settings.mapTokenPreviewHint')}
      </div>
    )
  }

  if (webglFailed) {
    return (
      <div className="relative w-full h-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
        <div ref={containerRef} className="absolute w-0 h-0 overflow-hidden pointer-events-none" aria-hidden />
        <div className="absolute top-1 left-1 right-1 z-10 px-2 py-1 text-[11px] leading-snug rounded bg-amber-50 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/60">
          {t('settings.mapWebglUnavailable')}
        </div>
        <MapView
          places={[]}
          dayPlaces={[]}
          route={null}
          selectedPlaceId={null}
          onMarkerClick={null}
          onMapClick={(e: { latlng?: { lat: number; lng: number }; lat?: number; lng?: number }) => {
            const lat = e.latlng?.lat ?? e.lat
            const lng = e.latlng?.lng ?? e.lng
            if (lat != null && lng != null) onClick?.({ lat, lng })
          }}
          center={[lat, lng]}
          zoom={zoom}
          tileUrl={tileUrl || undefined}
          fitKey={null}
          dayOrderMap={[]}
          leftWidth={0}
          rightWidth={0}
          hasInspector={false}
        />
      </div>
    )
  }

  return <div ref={containerRef} style={{ width: '100%', height: '100%', borderRadius: '8px', overflow: 'hidden' }} />
}
