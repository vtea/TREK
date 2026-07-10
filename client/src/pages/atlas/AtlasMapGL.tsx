import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import mapboxgl from 'mapbox-gl'
import maplibregl from 'maplibre-gl'
import 'mapbox-gl/dist/mapbox-gl.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import { useSettingsStore } from '../../store/settingsStore'
import { styleForActiveProvider, basemapLanguage, type GlMapProvider } from '../../components/Map/glProviders'
import { withMapboxTelemetryOptions, createGlMap } from '../../components/Map/mapboxInit'
import { AtlasMapLeaflet } from './AtlasMapLeaflet'
import { useTranslation } from '../../i18n'
import type { AtlasMapHandle } from './AtlasMapHandle'
import type { AtlasMapProps } from './atlasMapTypes'
import {
  enrichCountryGeoJson,
  enrichRegionGeoJson,
  mergeRegionFeatures,
  buildCountryMap,
  buildVisitedCountryTooltipHtml,
  buildSimpleCountryTooltipHtml,
  buildRegionTooltipHtml,
  buildBucketTooltipHtml,
  findVisitedRegionEntry,
  BUCKET_MARKER_HTML,
  ATLAS_MIN_ZOOM,
  ATLAS_MAX_ZOOM,
  ATLAS_CITY_ZOOM,
  atlasCountryFillOpacity,
  atlasRegionFillOpacity,
  atlasRegionStrokeWeight,
} from './atlasMapLayers'

const COUNTRIES_SOURCE = 'atlas-countries'
const REGIONS_SOURCE = 'atlas-regions'

interface AtlasMapGLProps extends AtlasMapProps {
  glProvider: GlMapProvider
}

function computeFeatureBounds(feature: GeoJSON.Feature): mapboxgl.LngLatBounds | null {
  const coords: [number, number][] = []
  const geom = feature.geometry
  if (!geom) return null
  const walk = (g: GeoJSON.Geometry) => {
    if (g.type === 'Point') coords.push(g.coordinates as [number, number])
    else if (g.type === 'MultiPoint' || g.type === 'LineString') (g.coordinates as [number, number][]).forEach(c => coords.push(c))
    else if (g.type === 'MultiLineString' || g.type === 'Polygon') (g.coordinates as [number, number][][]).forEach(ring => ring.forEach(c => coords.push(c)))
    else if (g.type === 'MultiPolygon') (g.coordinates as [number, number][][][]).forEach(poly => poly.forEach(ring => ring.forEach(c => coords.push(c))))
    else if (g.type === 'GeometryCollection') g.geometries.forEach(walk)
  }
  walk(geom)
  if (!coords.length) return null
  const bounds = new mapboxgl.LngLatBounds(coords[0], coords[0])
  coords.forEach(c => bounds.extend(c))
  return bounds
}

function updateRegionVisibility(map: { getZoom: () => number; getLayer: (id: string) => unknown; setLayoutProperty: (layer: string, prop: string, val: string) => void }) {
  const vis = map.getZoom() >= 6 ? 'visible' : 'none'
  if (map.getLayer('atlas-regions-fill')) map.setLayoutProperty('atlas-regions-fill', 'visibility', vis)
  if (map.getLayer('atlas-regions-outline')) map.setLayoutProperty('atlas-regions-outline', 'visibility', vis)
}

function updateCountryOpacityForZoom(map: { getZoom: () => number; getLayer: (id: string) => unknown; setPaintProperty: (layer: string, prop: string, val: unknown) => void }) {
  const z = map.getZoom()
  if (!map.getLayer('atlas-countries-fill')) return
  map.setPaintProperty('atlas-countries-fill', 'fill-opacity', [
    'case',
    ['boolean', ['feature-state', 'hover'], false], 0.6,
    ['==', ['get', 'atlas_visited'], true], atlasCountryFillOpacity(true, z),
    atlasCountryFillOpacity(false, z),
  ])
}

function updateRegionOpacityForZoom(map: { getZoom: () => number; getLayer: (id: string) => unknown; setPaintProperty: (layer: string, prop: string, val: unknown) => void }) {
  const z = map.getZoom()
  if (!map.getLayer('atlas-regions-fill')) return
  map.setPaintProperty('atlas-regions-fill', 'fill-opacity', [
    'case',
    ['==', ['get', 'atlas_visited'], true], atlasRegionFillOpacity(true, z),
    atlasRegionFillOpacity(false, z),
  ])
  if (map.getLayer('atlas-regions-outline')) {
    map.setPaintProperty('atlas-regions-outline', 'line-width', [
      'case',
      ['==', ['get', 'atlas_visited'], true], atlasRegionStrokeWeight(true, z),
      atlasRegionStrokeWeight(false, z),
    ])
  }
}

export const AtlasMapGL = forwardRef<AtlasMapHandle, AtlasMapGLProps>(function AtlasMapGL(props, ref) {
  const {
    dark, geoData, data, visitedRegions, regionGeoCache, regionGeoLoaded,
    bucketList, regionTooltipRef, onMarkCountry, onUnmarkCountry, onRegionConfirm,
    onCountryDetail, onLoadRegionsForViewport, resolveName, language, t,
    fitCountryCode, onFitCountryDone, fitViewTarget, onFitViewDone, glProvider,
  } = props

  const settings = useSettingsStore(s => s.settings)
  const mapboxToken = useSettingsStore(s => s.mapCredentials.mapbox_access_token || '')
  const { t: tr } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const leafletFallbackRef = useRef<AtlasMapHandle>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null)
  const countryBoundsRef = useRef<Record<string, mapboxgl.LngLatBounds>>({})
  const bucketMarkersRef = useRef<Array<{ remove: () => void }>>([])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const popupRef = useRef<any>(null)
  const hoveredCountryRef = useRef<string | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const [webglFailed, setWebglFailed] = useState(false)
  const isMapLibre = glProvider === 'maplibre-gl'
  const gl = (isMapLibre ? maplibregl : mapboxgl) as typeof mapboxgl

  const propsRef = useRef(props)
  propsRef.current = props

  const enrichedCountries = useMemo(() => {
    if (!geoData || !data) return null
    return enrichCountryGeoJson(geoData, data, dark)
  }, [geoData, data, dark])

  useEffect(() => {
    if (!enrichedCountries) {
      countryBoundsRef.current = {}
      return
    }
    const bounds: Record<string, mapboxgl.LngLatBounds> = {}
    for (const f of enrichedCountries.features) {
      const code = (f.properties as Record<string, string>)?.atlas_country_code
      if (!code) continue
      const b = computeFeatureBounds(f)
      if (b) bounds[code] = bounds[code] ? bounds[code].extend(b) : b
    }
    countryBoundsRef.current = bounds
  }, [enrichedCountries])

  const enrichedRegions = useMemo(() => {
    if (Object.keys(regionGeoCache).length === 0) return null
    return enrichRegionGeoJson(mergeRegionFeatures(regionGeoCache), data, visitedRegions, dark)
  }, [regionGeoCache, regionGeoLoaded, data, visitedRegions, dark])

  const flushGeoData = (map: typeof mapRef.current) => {
    if (!map) return
    const countriesSrc = map.getSource(COUNTRIES_SOURCE)
    if (countriesSrc?.setData && enrichedCountries) countriesSrc.setData(enrichedCountries)
    const regionsSrc = map.getSource(REGIONS_SOURCE)
    if (regionsSrc?.setData) {
      regionsSrc.setData(enrichedRegions || { type: 'FeatureCollection', features: [] })
    }
    updateRegionVisibility(map)
    updateCountryOpacityForZoom(map)
    updateRegionOpacityForZoom(map)
  }

  useImperativeHandle(ref, () => ({
    fitCountryBounds: (countryCode: string) => {
      if (webglFailed) return leafletFallbackRef.current?.fitCountryBounds(countryCode)
      const map = mapRef.current
      const b = countryBoundsRef.current[countryCode]
      if (map && b) map.fitBounds(b, { padding: 24, maxZoom: 6, animate: true })
    },
    flyToPoint: (lat: number, lng: number, zoom = ATLAS_CITY_ZOOM) => {
      if (webglFailed) return leafletFallbackRef.current?.flyToPoint(lat, lng, zoom)
      const map = mapRef.current
      if (map) map.flyTo({ center: [lng, lat], zoom, animate: true })
    },
    invalidateSize: () => {
      if (webglFailed) return leafletFallbackRef.current?.invalidateSize()
      mapRef.current?.resize()
    },
    getVisibleCountryCodes: () => {
      if (webglFailed) return leafletFallbackRef.current?.getVisibleCountryCodes() ?? []
      const map = mapRef.current
      if (!map) return []
      const bounds = map.getBounds()
      return Object.entries(countryBoundsRef.current)
        .filter(([, b]) => bounds.intersects(b))
        .map(([code]) => code)
    },
  }), [webglFailed])

  useEffect(() => {
    if (!containerRef.current) return
    setMapReady(false)
    setWebglFailed(false)
    if (glProvider === 'mapbox-gl') mapboxgl.accessToken = mapboxToken

    const style = styleForActiveProvider(glProvider, settings.mapbox_style, settings.maplibre_style)
    const map = createGlMap(gl, withMapboxTelemetryOptions({
      container: containerRef.current,
      style,
      center: [0, 25],
      zoom: 3,
      minZoom: ATLAS_MIN_ZOOM,
      maxZoom: ATLAS_MAX_ZOOM,
      maxBounds: [[-220, -90], [220, 90]],
      attributionControl: false,
      pitch: 0,
      bearing: 0,
    }, isMapLibre))
    if (!map) {
      setWebglFailed(true)
      return
    }
    map.addControl(new gl.NavigationControl({ showCompass: false }), 'bottom-right')
    mapRef.current = map

    const clearHover = () => {
      const prev = hoveredCountryRef.current
      if (prev && map.getSource(COUNTRIES_SOURCE)) {
        try { map.setFeatureState({ source: COUNTRIES_SOURCE, id: prev }, { hover: false }) } catch { /* */ }
      }
      hoveredCountryRef.current = null
    }

    const onStyleLoad = () => {
      if (!map.getSource(COUNTRIES_SOURCE)) {
        map.addSource(COUNTRIES_SOURCE, {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] },
          promoteId: 'atlas_country_code',
        })
        map.addLayer({
          id: 'atlas-countries-fill',
          type: 'fill',
          source: COUNTRIES_SOURCE,
          paint: {
            'fill-color': ['get', 'atlas_fill'],
            'fill-opacity': [
              'case',
              ['boolean', ['feature-state', 'hover'], false], 0.6,
              ['get', 'atlas_fill_opacity'],
            ],
          },
        })
        map.addLayer({
          id: 'atlas-countries-outline',
          type: 'line',
          source: COUNTRIES_SOURCE,
          paint: {
            'line-color': dark ? '#333' : '#cbd5e1',
            'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 2, 0.5],
          },
        })
      }
      if (!map.getSource(REGIONS_SOURCE)) {
        map.addSource(REGIONS_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
        map.addLayer({
          id: 'atlas-regions-fill',
          type: 'fill',
          source: REGIONS_SOURCE,
          layout: { visibility: 'none' },
          paint: {
            'fill-color': ['get', 'atlas_fill'],
            'fill-opacity': ['get', 'atlas_fill_opacity'],
          },
        })
        map.addLayer({
          id: 'atlas-regions-outline',
          type: 'line',
          source: REGIONS_SOURCE,
          layout: { visibility: 'none' },
          paint: {
            'line-color': dark ? '#555' : '#94a3b8',
            'line-width': 1,
          },
        })
      }
      setMapReady(true)
    }

    map.on('load', onStyleLoad)
    if (map.isStyleLoaded()) onStyleLoad()

    map.on('zoomend', () => {
      updateRegionVisibility(map)
      updateCountryOpacityForZoom(map)
      updateRegionOpacityForZoom(map)
      if (map.getZoom() >= 5) propsRef.current.onLoadRegionsForViewport()
    })
    map.on('moveend', () => {
      if (map.getZoom() >= 6) propsRef.current.onLoadRegionsForViewport()
    })

    map.on('click', 'atlas-countries-fill', (e: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
      if (map.getZoom() >= 5) return
      const f = e.features?.[0]
      if (!f) return
      const p = f.properties || {}
      const code = String(p.atlas_country_code || '')
      const visited = p.atlas_visited === true || p.atlas_visited === 'true'
      if (!code) return
      const { onMarkCountry: mark, onUnmarkCountry: unmark, resolveName: rn } = propsRef.current
      if (visited) {
        const tripCount = Number(p.atlas_trip_count || 0)
        const placeCount = Number(p.atlas_place_count || 0)
        if (placeCount === 0 && tripCount === 0) unmark(code)
      } else {
        mark(code, rn(code))
      }
    })

    map.on('click', 'atlas-regions-fill', (e: { features?: Array<{ properties?: Record<string, unknown> }> }) => {
      const f = e.features?.[0]
      if (!f) return
      const p = f.properties || {}
      const countryA2 = String(p.iso_a2 || '').toUpperCase()
      const regionName = String(p.name || '')
      const regionCode = String(p.iso_3166_2 || '')
      const countryName = String(p.admin || '')
      const visited = p.atlas_visited === true || p.atlas_visited === 'true'
      if (!countryA2) return
      const { visitedRegions: vr, onRegionConfirm: confirm, onCountryDetail: detail } = propsRef.current
      if (visited) {
        const nameEn = String(p.name_en || '')
        const regionEntry = findVisitedRegionEntry(vr, countryA2, regionCode, nameEn)
        if (regionEntry?.manuallyMarked) {
          confirm({ type: 'unmark-region', code: countryA2, name: regionName, regionCode, countryName })
        } else {
          detail(countryA2)
        }
      } else {
        confirm({ type: 'choose-region', code: countryA2, name: regionName, regionCode, countryName })
      }
    })

    map.on('mousemove', 'atlas-countries-fill', (e: { lngLat: { lng: number; lat: number }; features?: Array<{ properties?: Record<string, unknown> }> }) => {
      if (map.getZoom() >= 5) {
        map.getCanvas().style.cursor = ''
        clearHover()
        popupRef.current?.remove()
        return
      }
      map.getCanvas().style.cursor = 'pointer'
      const f = e.features?.[0]
      if (!f) return
      const p = f.properties || {}
      const code = String(p.atlas_country_code || '')
      const visited = p.atlas_visited === true || p.atlas_visited === 'true'
      if (!code) return

      if (hoveredCountryRef.current !== code) {
        clearHover()
        hoveredCountryRef.current = code
        try { map.setFeatureState({ source: COUNTRIES_SOURCE, id: code }, { hover: true }) } catch { /* */ }
      }

      const cur = propsRef.current
      let html = ''
      if (visited && cur.data) {
        const countryMap = buildCountryMap(cur.data)
        const a3 = String(p.atlas_a3 || '')
        const c = countryMap[a3]
        if (c) html = buildVisitedCountryTooltipHtml(c, cur.resolveName(code), cur.dark, cur.language, cur.t)
      } else {
        html = buildSimpleCountryTooltipHtml(cur.resolveName(code))
      }
      if (!popupRef.current) {
        popupRef.current = new gl.Popup({ closeButton: false, closeOnClick: false, className: 'atlas-tooltip', offset: 10 })
      }
      popupRef.current.setLngLat(e.lngLat).setHTML(html).addTo(map)
    })
    map.on('mouseleave', 'atlas-countries-fill', () => {
      map.getCanvas().style.cursor = ''
      clearHover()
      popupRef.current?.remove()
    })

    map.on('mousemove', 'atlas-regions-fill', (e: { originalEvent: MouseEvent; features?: Array<{ properties?: Record<string, unknown> }> }) => {
      map.getCanvas().style.cursor = 'pointer'
      const f = e.features?.[0]
      if (!f) return
      const p = f.properties || {}
      const tt = regionTooltipRef.current
      if (tt) {
        tt.style.display = 'block'
        tt.style.left = e.originalEvent.clientX + 12 + 'px'
        tt.style.top = e.originalEvent.clientY - 10 + 'px'
        const visited = p.atlas_visited === true || p.atlas_visited === 'true'
        const count = Number(p.atlas_region_count || 0)
        tt.innerHTML = buildRegionTooltipHtml(String(p.name || ''), String(p.admin || ''), visited, count, propsRef.current.t)
      }
    })
    map.on('mouseleave', 'atlas-regions-fill', () => {
      map.getCanvas().style.cursor = ''
      const tt = regionTooltipRef.current
      if (tt) tt.style.display = 'none'
    })

    try {
      const lang = basemapLanguage(language)
      if (typeof map.setLanguage === 'function') map.setLanguage(lang)
    } catch { /* */ }

    return () => {
      popupRef.current?.remove()
      popupRef.current = null
      bucketMarkersRef.current.forEach(m => m.remove())
      bucketMarkersRef.current = []
      try { map.remove() } catch { /* noop */ }
      mapRef.current = null
      setMapReady(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glProvider, mapboxToken, settings.mapbox_style, settings.maplibre_style, dark])

  useEffect(() => {
    if (!mapReady || !mapRef.current) return
    flushGeoData(mapRef.current)
  }, [mapReady, enrichedCountries, enrichedRegions])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    bucketMarkersRef.current.forEach(m => m.remove())
    bucketMarkersRef.current = []
    for (const b of bucketList.filter(x => x.lat && x.lng)) {
      const el = document.createElement('div')
      el.innerHTML = BUCKET_MARKER_HTML
      const marker = new gl.Marker({ element: el, anchor: 'center' })
        .setLngLat([b.lng!, b.lat!])
        .setPopup(new gl.Popup({ offset: 14, className: 'atlas-tooltip', closeButton: false }).setHTML(
          buildBucketTooltipHtml(b.name, b.notes),
        ))
        .addTo(map)
      bucketMarkersRef.current.push(marker)
    }
  }, [bucketList, mapReady, gl])

  useEffect(() => {
    if (!fitCountryCode) return
    const map = mapRef.current
    const b = countryBoundsRef.current[fitCountryCode]
    if (map && b) {
      map.fitBounds(b, { padding: 24, maxZoom: 6, animate: true })
      onFitCountryDone()
    }
  }, [fitCountryCode, onFitCountryDone, enrichedCountries, mapReady])

  useEffect(() => {
    if (!fitViewTarget) return
    const map = mapRef.current
    if (map) {
      map.flyTo({ center: [fitViewTarget.lng, fitViewTarget.lat], zoom: fitViewTarget.zoom ?? ATLAS_CITY_ZOOM, animate: true })
      onFitViewDone()
    }
  }, [fitViewTarget, onFitViewDone, mapReady])

  if (webglFailed) {
    const { glProvider: _gl, ...leafletProps } = props
    return (
      <div style={{ position: 'absolute', inset: 0, zIndex: 1 }}>
        <div ref={containerRef} className="absolute w-0 h-0 overflow-hidden pointer-events-none" aria-hidden />
        <div className="absolute top-1 left-1 right-1 z-10 px-2 py-1 text-[11px] leading-snug rounded bg-amber-50 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/60 pointer-events-none">
          {tr('settings.mapWebglUnavailable')}
        </div>
        <AtlasMapLeaflet ref={leafletFallbackRef} {...leafletProps} />
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      style={{ position: 'absolute', inset: 0, zIndex: 1, background: dark ? '#1a1a2e' : '#f0f0f0' }}
    />
  )
})
