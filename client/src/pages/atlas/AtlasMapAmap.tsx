import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import AMapLoader from '@amap/amap-jsapi-loader'
import { wgs84ToGcj02 } from '@trek/shared'
import { applyAmapStyle, normalizeAmapStyle } from '../../components/Map/amapStyles'
import { useSettingsStore } from '../../store/settingsStore'
import type { AtlasMapHandle } from './AtlasMapHandle'
import type { AtlasMapProps } from './atlasMapTypes'
import { toGcjGeoJson } from './atlasMapCoords'
import {
  enrichCountryGeoJson,
  enrichRegionGeoJson,
  mergeRegionFeatures,
  buildCountryMap,
  buildVisitedCountryTooltipHtml,
  buildSimpleCountryTooltipHtml,
  buildRegionTooltipHtml,
  findVisitedRegionEntry,
  BUCKET_MARKER_HTML,
  atlasCountryStrokeHover,
  atlasCountryStrokeMuted,
  ATLAS_MIN_ZOOM,
  ATLAS_MAX_ZOOM,
  ATLAS_CITY_ZOOM,
  atlasCountryFillOpacity,
  atlasRegionFillOpacity,
  atlasRegionStrokeWeight,
} from './atlasMapLayers'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AMapNS = any

type AmapOverlayEntry = {
  polygon: AMapNS
  visited: boolean
  strokeColor: string
  kind: 'country' | 'region'
}

function applyAmapOverlayOpacity(entries: AmapOverlayEntry[], zoom: number): void {
  for (const entry of entries) {
    const fillOpacity = entry.kind === 'country'
      ? atlasCountryFillOpacity(entry.visited, zoom)
      : atlasRegionFillOpacity(entry.visited, zoom)
    const strokeWeight = entry.kind === 'region'
      ? atlasRegionStrokeWeight(entry.visited, zoom)
      : 0.5
    entry.polygon.setOptions({ fillOpacity, strokeWeight, strokeColor: entry.strokeColor })
  }
}

function computeBounds(features: GeoJSON.Feature[]): { minLng: number; minLat: number; maxLng: number; maxLat: number } | null {
  let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity
  const walk = (coords: unknown) => {
    if (!Array.isArray(coords)) return
    if (typeof coords[0] === 'number') {
      const [lng, lat] = coords as [number, number]
      minLng = Math.min(minLng, lng); maxLng = Math.max(maxLng, lng)
      minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat)
      return
    }
    coords.forEach(walk)
  }
  for (const f of features) {
    const g = f.geometry
    if (g && 'coordinates' in g) walk((g as GeoJSON.Geometry & { coordinates: unknown }).coordinates)
  }
  if (!Number.isFinite(minLng)) return null
  return { minLng, minLat, maxLng, maxLat }
}

export const AtlasMapAmap = forwardRef<AtlasMapHandle, AtlasMapProps>(function AtlasMapAmap(props, ref) {
  const {
    dark, geoData, data, visitedRegions, regionGeoCache, regionGeoLoaded,
    bucketList, regionTooltipRef, onMarkCountry, onUnmarkCountry, onRegionConfirm,
    onCountryDetail, onLoadRegionsForViewport, resolveName, language, t,
    fitCountryCode, onFitCountryDone, fitViewTarget, onFitViewDone,
  } = props

  const amapWebKey = useSettingsStore(s => s.mapCredentials.amap_web_key)
  const amapSecurityCode = useSettingsStore(s => s.mapCredentials.amap_security_code)
  const amapStyle = useSettingsStore(s => normalizeAmapStyle(s.settings.amap_style))
  const amapStyleRef = useRef(amapStyle)
  amapStyleRef.current = amapStyle
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<AMapNS>(null)
  const amapRef = useRef<AMapNS>(null)
  const countryOverlaysRef = useRef<AMapNS[]>([])
  const regionOverlaysRef = useRef<AMapNS[]>([])
  const bucketMarkersRef = useRef<AMapNS[]>([])
  const countryBoundsRef = useRef<Record<string, { minLng: number; minLat: number; maxLng: number; maxLat: number }>>({})
  const overlayPolygonsRef = useRef<AmapOverlayEntry[]>([])
  const propsRef = useRef(props)
  propsRef.current = props
  const [mapReady, setMapReady] = useState(false)

  useImperativeHandle(ref, () => ({
    fitCountryBounds: (countryCode: string) => {
      const map = mapRef.current
      const b = countryBoundsRef.current[countryCode]
      if (map && b && amapRef.current) {
        map.setBounds(new amapRef.current.Bounds([b.minLng, b.minLat], [b.maxLng, b.maxLat]), false, [24, 24, 24, 24])
      }
    },
    flyToPoint: (lat: number, lng: number, zoom = ATLAS_CITY_ZOOM) => {
      const map = mapRef.current
      if (!map) return
      const gcj = wgs84ToGcj02(lat, lng)
      map.setZoomAndCenter(zoom, [gcj.lng, gcj.lat], false, 800)
    },
    invalidateSize: () => { /* AMap auto-resizes */ },
    getVisibleCountryCodes: () => {
      const map = mapRef.current
      if (!map) return []
      const bounds = map.getBounds()
      const sw = bounds.getSouthWest()
      const ne = bounds.getNorthEast()
      return Object.entries(countryBoundsRef.current).filter(([, b]) =>
        b.maxLng >= sw.lng && b.minLng <= ne.lng && b.maxLat >= sw.lat && b.minLat <= ne.lat,
      ).map(([code]) => code)
    },
  }), [])

  useEffect(() => {
    if (!containerRef.current || !amapWebKey) return
    let cancelled = false
    setMapReady(false)

    if (amapSecurityCode) {
      (window as unknown as { _AMapSecurityConfig?: { securityJsCode: string } })._AMapSecurityConfig = {
        securityJsCode: amapSecurityCode,
      }
    }

    AMapLoader.load({ key: amapWebKey, version: '2.0', plugins: ['AMap.GeoJSON', 'AMap.ToolBar', 'AMap.Scale'] })
      .then((AMap: AMapNS) => {
        if (cancelled || !containerRef.current) return
        amapRef.current = AMap
        const center = wgs84ToGcj02(25, 0)
        const map = new AMap.Map(containerRef.current, {
          zoom: 3,
          center: [center.lng, center.lat],
          viewMode: '2D',
          zooms: [ATLAS_MIN_ZOOM, ATLAS_MAX_ZOOM],
        })
        mapRef.current = map
        applyAmapStyle(map, AMap, amapStyleRef.current)
        map.addControl(new AMap.ToolBar({ position: 'RB' }))

        map.on('zoomend', () => {
          const z = map.getZoom()
          regionOverlaysRef.current.forEach(o => o.setMap(z >= 6 ? map : null))
          applyAmapOverlayOpacity(overlayPolygonsRef.current, z)
          if (z >= 5) propsRef.current.onLoadRegionsForViewport()
        })
        map.on('moveend', () => {
          if (map.getZoom() >= 6) propsRef.current.onLoadRegionsForViewport()
        })
        setMapReady(true)
      })
      .catch(err => console.error('[AtlasMapAmap] Failed to load:', err))

    return () => {
      cancelled = true
      countryOverlaysRef.current.forEach(o => o.setMap?.(null))
      regionOverlaysRef.current.forEach(o => o.setMap?.(null))
      bucketMarkersRef.current.forEach(m => m.setMap?.(null))
      mapRef.current?.destroy?.()
      mapRef.current = null
      amapRef.current = null
      setMapReady(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amapWebKey, amapSecurityCode])

  useEffect(() => {
    if (!mapRef.current || !amapRef.current) return
    applyAmapStyle(mapRef.current, amapRef.current, amapStyle)
  }, [amapStyle])

  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!mapReady || !map || !AMap || !geoData || !data) return

    countryOverlaysRef.current.forEach(o => o.setMap?.(null))
    countryOverlaysRef.current = []
    countryBoundsRef.current = {}
    overlayPolygonsRef.current = overlayPolygonsRef.current.filter(e => e.kind === 'region')

    const enriched = toGcjGeoJson(enrichCountryGeoJson(geoData, data, dark))
    const countryMap = buildCountryMap(data)
    const mapZoom = map.getZoom()
    const byCode: Record<string, GeoJSON.Feature[]> = {}
    for (const f of enriched.features) {
      const code = (f.properties as Record<string, string>)?.atlas_country_code
      if (!code) continue
      if (!byCode[code]) byCode[code] = []
      byCode[code].push(f)
    }

    for (const [code, features] of Object.entries(byCode)) {
      const b = computeBounds(features)
      if (b) countryBoundsRef.current[code] = b

      const geojson = new AMap.GeoJSON({
        geoJSON: { type: 'FeatureCollection', features },
        getPolygon: (feature: { properties?: Record<string, string | boolean | number> }, lnglats: number[][][]) => {
          const p = feature.properties || {}
          const visited = p.atlas_visited === true
          const strokeColor = String(p.atlas_stroke || (dark ? '#333' : '#cbd5e1'))
          const polygon = new AMap.Polygon({
            path: lnglats,
            fillColor: String(p.atlas_fill || '#ccc'),
            fillOpacity: atlasCountryFillOpacity(visited, mapZoom),
            strokeColor,
            strokeWeight: 0.5,
            cursor: 'pointer',
          })
          overlayPolygonsRef.current.push({ polygon, visited, strokeColor, kind: 'country' })
          polygon.on('click', () => {
            if ((mapRef.current?.getZoom() ?? 0) >= 5) return
            const cur = propsRef.current
            if (visited) {
              const tripCount = Number(p.atlas_trip_count || 0)
              const placeCount = Number(p.atlas_place_count || 0)
              if (placeCount === 0 && tripCount === 0) cur.onUnmarkCountry(code)
            } else {
              cur.onMarkCountry(code, cur.resolveName(code))
            }
          })
          polygon.on('mouseover', (e: { lnglat?: { lng: number; lat: number }; pixel?: { x: number; y: number } }) => {
            polygon.setOptions({ fillOpacity: visited ? 0.6 : 0.5, strokeWeight: 2, strokeColor: atlasCountryStrokeHover(dark) })
            const cur = propsRef.current
            const a3 = String(p.atlas_a3 || '')
            const c = countryMap[a3]
            const tt = cur.regionTooltipRef.current
            if (tt) {
              tt.style.display = 'block'
              const ev = e as { originEvent?: MouseEvent }
              const x = ev.originEvent?.clientX ?? 0
              const y = ev.originEvent?.clientY ?? 0
              tt.style.left = x + 12 + 'px'
              tt.style.top = y - 10 + 'px'
              tt.innerHTML = visited && c
                ? buildVisitedCountryTooltipHtml(c, cur.resolveName(code), cur.dark, cur.language, cur.t)
                : buildSimpleCountryTooltipHtml(cur.resolveName(code))
            }
          })
          polygon.on('mouseout', () => {
            const z = mapRef.current?.getZoom() ?? mapZoom
            polygon.setOptions({
              fillOpacity: atlasCountryFillOpacity(visited, z),
              strokeWeight: 0.5,
              strokeColor,
            })
            const tt = propsRef.current.regionTooltipRef.current
            if (tt) tt.style.display = 'none'
          })
          return polygon
        },
      })
      geojson.setMap(map)
      countryOverlaysRef.current.push(geojson)
    }
  }, [mapReady, geoData, data, dark])

  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!mapReady || !map || !AMap || Object.keys(regionGeoCache).length === 0) return

    regionOverlaysRef.current.forEach(o => o.setMap?.(null))
    regionOverlaysRef.current = []
    overlayPolygonsRef.current = overlayPolygonsRef.current.filter(e => e.kind === 'country')

    const enriched = toGcjGeoJson(enrichRegionGeoJson(mergeRegionFeatures(regionGeoCache), data, visitedRegions, dark))
    const show = map.getZoom() >= 6
    const mapZoom = map.getZoom()

    const geojson = new AMap.GeoJSON({
      geoJSON: enriched,
      getPolygon: (feature: { properties?: Record<string, string | boolean | number> }, lnglats: number[][][]) => {
        const p = feature.properties || {}
        const visited = p.atlas_visited === true
        const countryA2 = String(p.iso_a2 || '').toUpperCase()
        const regionName = String(p.name || '')
        const regionCode = String(p.iso_3166_2 || '')
        const countryName = String(p.admin || '')
        const count = Number(p.atlas_region_count || 0)
        const strokeColor = String(p.atlas_stroke || (dark ? '#555' : '#94a3b8'))
        const polygon = new AMap.Polygon({
          path: lnglats,
          fillColor: String(p.atlas_fill || '#6366f1'),
          fillOpacity: atlasRegionFillOpacity(visited, mapZoom),
          strokeColor,
          strokeWeight: atlasRegionStrokeWeight(visited, mapZoom),
          cursor: 'pointer',
        })
        overlayPolygonsRef.current.push({ polygon, visited, strokeColor, kind: 'region' })
        polygon.on('click', () => {
          if (!countryA2) return
          const cur = propsRef.current
          if (visited) {
            const regionEntry = findVisitedRegionEntry(cur.visitedRegions, countryA2, regionCode, String(p.name_en || ''))
            if (regionEntry?.manuallyMarked) {
              cur.onRegionConfirm({ type: 'unmark-region', code: countryA2, name: regionName, regionCode, countryName })
            } else {
              cur.onCountryDetail(countryA2)
            }
          } else {
            cur.onRegionConfirm({ type: 'choose-region', code: countryA2, name: regionName, regionCode, countryName })
          }
        })
        polygon.on('mouseover', (e: { originEvent?: MouseEvent }) => {
          polygon.setOptions({ fillOpacity: visited ? 0.95 : 0.15, strokeWeight: 2, strokeColor: atlasCountryStrokeHover(dark) })
          const tt = propsRef.current.regionTooltipRef.current
          if (tt) {
            tt.style.display = 'block'
            tt.style.left = (e.originEvent?.clientX ?? 0) + 12 + 'px'
            tt.style.top = (e.originEvent?.clientY ?? 0) - 10 + 'px'
            tt.innerHTML = buildRegionTooltipHtml(regionName, countryName, visited, count, propsRef.current.t)
          }
        })
        polygon.on('mouseout', () => {
          const z = mapRef.current?.getZoom() ?? mapZoom
          polygon.setOptions({
            fillOpacity: atlasRegionFillOpacity(visited, z),
            strokeWeight: atlasRegionStrokeWeight(visited, z),
            strokeColor,
          })
          const tt = propsRef.current.regionTooltipRef.current
          if (tt) tt.style.display = 'none'
        })
        return polygon
      },
    })
    if (show) geojson.setMap(map)
    regionOverlaysRef.current.push(geojson)
  }, [mapReady, regionGeoLoaded, regionGeoCache, visitedRegions, data, dark, t])

  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!mapReady || !map || !AMap) return
    bucketMarkersRef.current.forEach(m => m.setMap?.(null))
    bucketMarkersRef.current = []
    for (const b of bucketList.filter(x => x.lat && x.lng)) {
      const gcj = wgs84ToGcj02(b.lat!, b.lng!)
      const marker = new AMap.Marker({
        position: [gcj.lng, gcj.lat],
        content: BUCKET_MARKER_HTML,
        anchor: 'center',
        title: b.name,
      })
      marker.setMap(map)
      bucketMarkersRef.current.push(marker)
    }
  }, [mapReady, bucketList])

  useEffect(() => {
    if (!fitCountryCode) return
    const map = mapRef.current
    const AMap = amapRef.current
    const b = countryBoundsRef.current[fitCountryCode]
    if (map && AMap && b) {
      map.setBounds(new AMap.Bounds([b.minLng, b.minLat], [b.maxLng, b.maxLat]), false, [24, 24, 24, 24])
      onFitCountryDone()
    }
  }, [fitCountryCode, onFitCountryDone, mapReady, geoData, data])

  useEffect(() => {
    if (!fitViewTarget) return
    const map = mapRef.current
    if (map) {
      const gcj = wgs84ToGcj02(fitViewTarget.lat, fitViewTarget.lng)
      map.setZoomAndCenter(fitViewTarget.zoom ?? ATLAS_CITY_ZOOM, [gcj.lng, gcj.lat], false, 800)
      onFitViewDone()
    }
  }, [fitViewTarget, onFitViewDone, mapReady])

  if (!amapWebKey) {
    return (
      <div style={{ position: 'absolute', inset: 0, zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: dark ? '#1a1a2e' : '#f0f0f0' }}>
        <span style={{ color: dark ? '#94a3b8' : '#64748b', fontSize: 14 }}>Amap Web Key required</span>
      </div>
    )
  }

  return (
    <div ref={containerRef} style={{ position: 'absolute', inset: 0, zIndex: 1, background: dark ? '#1a1a2e' : '#f0f0f0' }} />
  )
})
