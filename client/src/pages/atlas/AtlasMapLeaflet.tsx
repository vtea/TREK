import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import L from 'leaflet'
import { useSettingsStore } from '../../store/settingsStore'
import type { AtlasMapHandle } from './AtlasMapHandle'
import type { AtlasMapProps } from './atlasMapTypes'
import {
  buildCountryMap,
  buildVisitedCountryTooltipHtml,
  buildSimpleCountryTooltipHtml,
  buildRegionTooltipHtml,
  buildBucketTooltipHtml,
  enrichCountryGeoJson,
  enrichRegionGeoJson,
  getAtlasTileUrl,
  findVisitedRegionEntry,
  mergeRegionFeatures,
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

function applyLeafletCountryOpacity(layerGroup: L.GeoJSON | null, zoom: number, dark: boolean): void {
  layerGroup?.eachLayer((layer) => {
    const feature = (layer as L.Path & { feature?: GeoJSON.Feature }).feature
    if (!feature || !('setStyle' in layer)) return
    const p = feature.properties as Record<string, string | boolean>
    const visited = p?.atlas_visited === true
    ;(layer as L.Path).setStyle({
      fillOpacity: atlasCountryFillOpacity(visited, zoom),
      weight: 0.5,
      color: String(p?.atlas_stroke || (dark ? '#333' : '#cbd5e1')),
    })
  })
}

function applyLeafletRegionOpacity(layerGroup: L.GeoJSON | null, zoom: number, dark: boolean): void {
  layerGroup?.eachLayer((layer) => {
    const feature = (layer as L.Path & { feature?: GeoJSON.Feature }).feature
    if (!feature || !('setStyle' in layer)) return
    const p = feature.properties as Record<string, string | boolean>
    const visited = p?.atlas_visited === true
    ;(layer as L.Path).setStyle({
      fillOpacity: atlasRegionFillOpacity(visited, zoom),
      weight: atlasRegionStrokeWeight(visited, zoom),
      color: String(p?.atlas_stroke || (dark ? '#555' : '#94a3b8')),
    })
  })
}

export const AtlasMapLeaflet = forwardRef<AtlasMapHandle, AtlasMapProps>(function AtlasMapLeaflet(props, ref) {
  const {
    dark, geoData, data, visitedRegions, regionGeoCache, regionGeoLoaded,
    bucketList, regionTooltipRef, onMarkCountry, onUnmarkCountry, onRegionConfirm,
    onCountryDetail, onLoadRegionsForViewport, resolveName, language, t,
    fitCountryCode, onFitCountryDone, fitViewTarget, onFitViewDone,
  } = props

  const mapTileUrl = useSettingsStore(s => s.settings.map_tile_url)
  const containerRef = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<L.Map | null>(null)
  const geoLayerRef = useRef<L.GeoJSON | null>(null)
  const regionLayerRef = useRef<L.GeoJSON | null>(null)
  const bucketMarkersRef = useRef<L.LayerGroup | null>(null)
  const countryLayerByA2 = useRef<Record<string, L.Layer>>({})
  const [mapReadyKey, setMapReadyKey] = useState(0)

  useImperativeHandle(ref, () => ({
    fitCountryBounds: (countryCode: string) => {
      const layer = countryLayerByA2.current[countryCode]
      try {
        if (layer && 'getBounds' in layer && mapInstance.current) {
          mapInstance.current.fitBounds((layer as L.Polygon).getBounds(), { padding: [24, 24], animate: true, maxZoom: 6 })
        }
      } catch { /* */ }
    },
    flyToPoint: (lat: number, lng: number, zoom = ATLAS_CITY_ZOOM) => {
      mapInstance.current?.flyTo([lat, lng], zoom, { animate: true, duration: 0.8 })
    },
    invalidateSize: () => { mapInstance.current?.invalidateSize() },
    getVisibleCountryCodes: () => {
      const map = mapInstance.current
      if (!map) return []
      const bounds = map.getBounds()
      const codes: string[] = []
      for (const [code, layer] of Object.entries(countryLayerByA2.current)) {
        try {
          if ('getBounds' in layer && bounds.intersects((layer as L.Polygon).getBounds())) {
            codes.push(code)
          }
        } catch { /* */ }
      }
      return codes
    },
  }), [])

  useEffect(() => {
    if (!containerRef.current) return
    if (mapInstance.current) { mapInstance.current.remove(); mapInstance.current = null }

    const map = L.map(containerRef.current, {
      center: [25, 0],
      zoom: 3,
      minZoom: ATLAS_MIN_ZOOM,
      maxZoom: ATLAS_MAX_ZOOM,
      zoomControl: false,
      attributionControl: false,
      maxBounds: [[-90, -220], [90, 220]],
      maxBoundsViscosity: 1.0,
      fadeAnimation: false,
      preferCanvas: true,
    })

    L.control.zoom({ position: 'bottomright' }).addTo(map)

    const tileUrl = getAtlasTileUrl(dark, mapTileUrl)
    L.tileLayer(tileUrl, {
      maxZoom: ATLAS_MAX_ZOOM,
      keepBuffer: 25,
      updateWhenZooming: true,
      updateWhenIdle: false,
      tileSize: 256,
      zoomOffset: 0,
      crossOrigin: true,
      referrerPolicy: 'strict-origin-when-cross-origin',
    } as L.TileLayerOptions).addTo(map)

    L.tileLayer(tileUrl, {
      maxZoom: ATLAS_MAX_ZOOM,
      keepBuffer: 10,
      opacity: 0,
      tileSize: 256,
      crossOrigin: true,
      referrerPolicy: 'strict-origin-when-cross-origin',
    }).addTo(map)

    map.createPane('regionPane')
    map.getPane('regionPane')!.style.zIndex = '401'

    mapInstance.current = map
    setMapReadyKey(k => k + 1)

    map.on('zoomend', () => {
      const z = map.getZoom()
      const shouldShow = z >= 5
      applyLeafletCountryOpacity(geoLayerRef.current, z, dark)
      applyLeafletRegionOpacity(regionLayerRef.current, z, dark)
      if (shouldShow) {
        if (regionLayerRef.current && !map.hasLayer(regionLayerRef.current)) {
          regionLayerRef.current.addTo(map)
        }
        onLoadRegionsForViewport()
      } else {
        if (regionTooltipRef.current) regionTooltipRef.current.style.display = 'none'
        if (regionLayerRef.current && map.hasLayer(regionLayerRef.current)) {
          regionLayerRef.current.resetStyle()
          regionLayerRef.current.removeFrom(map)
        }
      }
    })

    map.on('moveend', () => {
      if (map.getZoom() >= 6) onLoadRegionsForViewport()
    })

    return () => {
      map.remove()
      mapInstance.current = null
      geoLayerRef.current = null
      regionLayerRef.current = null
      bucketMarkersRef.current = null
      countryLayerByA2.current = {}
    }
  }, [dark, mapTileUrl, onLoadRegionsForViewport, regionTooltipRef])

  useEffect(() => {
    if (!mapInstance.current || !geoData || !data) return

    const countryMap = buildCountryMap(data)
    const enriched = enrichCountryGeoJson(geoData, data, dark)
    const currentCenter = mapInstance.current.getCenter()
    const currentZoom = mapInstance.current.getZoom()

    if (geoLayerRef.current) mapInstance.current.removeLayer(geoLayerRef.current)
    countryLayerByA2.current = {}

    const canvasRenderer = L.canvas({ padding: 0.5, tolerance: 5 })

    geoLayerRef.current = L.geoJSON(enriched, {
      renderer: canvasRenderer,
      interactive: true,
      bubblingMouseEvents: false,
      style: (feature) => {
        const p = feature?.properties as Record<string, string | number | boolean>
        const visited = p?.atlas_visited === true
        const z = mapInstance.current?.getZoom() ?? 3
        return {
          fillColor: String(p?.atlas_fill || '#ccc'),
          fillOpacity: atlasCountryFillOpacity(visited, z),
          color: String(p?.atlas_stroke || (dark ? '#333' : '#cbd5e1')),
          weight: 0.5,
        }
      },
      onEachFeature: (feature, layer) => {
        const p = feature.properties as Record<string, string | number | boolean>
        const code = String(p?.atlas_country_code || '')
        const visited = p?.atlas_visited === true
        if (!code) return

        countryLayerByA2.current[code] = layer
        if (visited) {
          const c = countryMap[String(p?.atlas_a3 || '')]
          if (!c) return
          const name = resolveName(c.code)
          layer.bindTooltip(buildVisitedCountryTooltipHtml(c, name, dark, language, t), {
            sticky: true, permanent: false, className: 'atlas-tooltip', direction: 'top', offset: [0, -10], opacity: 1,
          })
          layer.on('click', () => {
            if (c.placeCount === 0 && c.tripCount === 0) onUnmarkCountry(c.code)
          })
          layer.on('mouseover', (e) => {
            e.target.setStyle({ fillOpacity: 0.6, weight: 2, color: atlasCountryStrokeHover(dark) })
          })
          layer.on('mouseout', (e) => {
            const z = mapInstance.current?.getZoom() ?? 3
            e.target.setStyle({
              fillOpacity: atlasCountryFillOpacity(true, z),
              weight: 0.5,
              color: String(p?.atlas_stroke || (dark ? '#333' : '#cbd5e1')),
            })
          })
        } else {
          const name = resolveName(code)
          layer.bindTooltip(buildSimpleCountryTooltipHtml(name), {
            sticky: true, className: 'atlas-tooltip', direction: 'top', offset: [0, -10], opacity: 1,
          })
          layer.on('click', () => onMarkCountry(code, name))
          layer.on('mouseover', (e) => {
            e.target.setStyle({ fillOpacity: 0.5, weight: 1.5, color: atlasCountryStrokeMuted(dark) })
          })
          layer.on('mouseout', (e) => {
            const z = mapInstance.current?.getZoom() ?? 3
            e.target.setStyle({
              fillOpacity: atlasCountryFillOpacity(false, z),
              weight: 0.5,
              color: String(p?.atlas_stroke || (dark ? '#333' : '#cbd5e1')),
            })
          })
        }
      },
    } as L.GeoJSONOptions & { renderer?: L.Renderer }).addTo(mapInstance.current)

    applyLeafletCountryOpacity(geoLayerRef.current, currentZoom, dark)
    mapInstance.current.setView(currentCenter, currentZoom, { animate: false })
  }, [geoData, data, dark, language, t, resolveName, onMarkCountry, onUnmarkCountry, mapReadyKey])

  useEffect(() => {
    if (!mapInstance.current) return
    if (regionLayerRef.current) {
      mapInstance.current.removeLayer(regionLayerRef.current)
      regionLayerRef.current = null
    }
    if (Object.keys(regionGeoCache).length === 0) return

    const enriched = enrichRegionGeoJson(mergeRegionFeatures(regionGeoCache), data, visitedRegions, dark)
    if (enriched.features.length === 0) return

    const svgRenderer = L.svg({ pane: 'regionPane' })

    regionLayerRef.current = L.geoJSON(enriched, {
      renderer: svgRenderer,
      interactive: true,
      pane: 'regionPane',
      style: (feature) => {
        const p = feature?.properties as Record<string, string | number | boolean>
        const visited = p?.atlas_visited === true
        const z = mapInstance.current?.getZoom() ?? 6
        return {
          fillColor: String(p?.atlas_fill || '#6366f1'),
          fillOpacity: atlasRegionFillOpacity(visited, z),
          color: String(p?.atlas_stroke || (dark ? '#555' : '#94a3b8')),
          weight: atlasRegionStrokeWeight(visited, z),
        }
      },
      onEachFeature: (feature, layer) => {
        const p = feature.properties as Record<string, string>
        const regionName = p?.name || ''
        const regionNameEn = p?.name_en || ''
        const countryName = p?.admin || ''
        const regionCode = p?.iso_3166_2 || ''
        const countryA2 = (p?.iso_a2 || '').toUpperCase()
        const visited = (feature.properties as Record<string, boolean>)?.atlas_visited === true
        const count = Number((feature.properties as Record<string, number>)?.atlas_region_count || 0)

        layer.on('click', () => {
          if (!countryA2) return
          if (visited) {
            const regionEntry = findVisitedRegionEntry(visitedRegions, countryA2, regionCode, regionNameEn)
            if (regionEntry?.manuallyMarked) {
              onRegionConfirm({ type: 'unmark-region', code: countryA2, name: regionName, regionCode, countryName })
            } else {
              onCountryDetail(countryA2)
            }
          } else {
            onRegionConfirm({ type: 'choose-region', code: countryA2, name: regionName, regionCode, countryName })
          }
        })
        layer.on('mouseover', (e: L.LeafletMouseEvent) => {
          e.target.setStyle(visited
            ? { fillOpacity: 0.95, weight: 2, color: atlasCountryStrokeHover(dark) }
            : { fillOpacity: 0.15, fillColor: atlasCountryStrokeHover(dark), weight: 1.5, color: atlasCountryStrokeHover(dark) })
          const tt = regionTooltipRef.current
          if (tt) {
            tt.style.display = 'block'
            tt.style.left = e.originalEvent.clientX + 12 + 'px'
            tt.style.top = e.originalEvent.clientY - 10 + 'px'
            tt.innerHTML = buildRegionTooltipHtml(regionName, countryName, visited, count, t)
          }
        })
        layer.on('mousemove', (e: L.LeafletMouseEvent) => {
          const tt = regionTooltipRef.current
          if (tt) { tt.style.left = e.originalEvent.clientX + 12 + 'px'; tt.style.top = e.originalEvent.clientY - 10 + 'px' }
        })
        layer.on('mouseout', (e: L.LeafletMouseEvent) => {
          const z = mapInstance.current?.getZoom() ?? 6
          e.target.setStyle({
            fillOpacity: atlasRegionFillOpacity(visited, z),
            weight: atlasRegionStrokeWeight(visited, z),
            color: String(p?.atlas_stroke || (dark ? '#555' : '#94a3b8')),
          })
          const tt = regionTooltipRef.current
          if (tt) tt.style.display = 'none'
        })
      },
    } as L.GeoJSONOptions & { renderer?: L.Renderer })

    if (mapInstance.current.getZoom() >= 6) {
      regionLayerRef.current.addTo(mapInstance.current)
    }
    applyLeafletRegionOpacity(regionLayerRef.current, mapInstance.current.getZoom(), dark)
  }, [regionGeoLoaded, visitedRegions, dark, data, regionGeoCache, onRegionConfirm, onCountryDetail, regionTooltipRef, t, mapReadyKey])

  useEffect(() => {
    if (!mapInstance.current) return
    if (bucketMarkersRef.current) mapInstance.current.removeLayer(bucketMarkersRef.current)
    if (bucketList.length === 0) return
    const markers = bucketList.filter(b => b.lat && b.lng).map(b => {
      const icon = L.divIcon({
        className: '',
        html: BUCKET_MARKER_HTML,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      })
      return L.marker([b.lat!, b.lng!], { icon }).bindTooltip(
        buildBucketTooltipHtml(b.name, b.notes),
        { className: 'atlas-tooltip', direction: 'top', offset: [0, -14] },
      )
    })
    bucketMarkersRef.current = L.layerGroup(markers).addTo(mapInstance.current)
  }, [bucketList, mapReadyKey])

  useEffect(() => {
    if (!fitCountryCode) return
    const layer = countryLayerByA2.current[fitCountryCode]
    try {
      if (layer && 'getBounds' in layer && mapInstance.current) {
        mapInstance.current.fitBounds((layer as L.Polygon).getBounds(), { padding: [24, 24], animate: true, maxZoom: 6 })
        onFitCountryDone()
      }
    } catch { /* retry when layers rebuild */ }
  }, [fitCountryCode, onFitCountryDone, mapReadyKey, geoData, data])

  useEffect(() => {
    if (!fitViewTarget || !mapInstance.current) return
    mapInstance.current.flyTo([fitViewTarget.lat, fitViewTarget.lng], fitViewTarget.zoom ?? ATLAS_CITY_ZOOM, { animate: true, duration: 0.8 })
    onFitViewDone()
  }, [fitViewTarget, onFitViewDone, mapReadyKey])

  return (
    <div
      ref={containerRef}
      style={{ position: 'absolute', inset: 0, zIndex: 1, background: dark ? '#1a1a2e' : '#f0f0f0' }}
    />
  )
})
