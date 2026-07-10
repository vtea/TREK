import { useEffect, useRef, useImperativeHandle, forwardRef, useCallback } from 'react'
import AMapLoader from '@amap/amap-jsapi-loader'
import { wgs84ToGcj02 } from '@trek/shared'
import { useSettingsStore } from '../../store/settingsStore'
import { applyAmapStyle, normalizeAmapStyle } from '../Map/amapStyles'
import { useMapConfigOverride } from '../Map/mapConfigOverride'
import type { JourneyMapHandle } from './JourneyMap'
import {
  buildJourneyMarkerItems,
  journeyMarkerSvg,
  MARKER_W,
  MARKER_H,
  type JourneyMapEntry,
  type JourneyMapMarkerItem,
} from './journeyMapMarkers'

interface Props {
  entries: JourneyMapEntry[]
  trail?: { lat: number; lng: number }[]
  height?: number
  dark?: boolean
  activeMarkerId?: string | null
  onMarkerClick?: (id: string, type?: string) => void
  fullScreen?: boolean
  paddingBottom?: number
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AMapNS = any

const EMPTY_TRAIL: { lat: number; lng: number }[] = []

function toGcj(lat: number, lng: number): [number, number] {
  const gcj = wgs84ToGcj02(lat, lng)
  return [gcj.lng, gcj.lat]
}

const JourneyMapAmap = forwardRef<JourneyMapHandle, Props>(function JourneyMapAmap(
  { entries, trail, height = 220, dark, activeMarkerId, onMarkerClick, fullScreen, paddingBottom },
  ref,
) {
  const stableTrail = trail || EMPTY_TRAIL
  const storeKey = useSettingsStore(s => s.mapCredentials.amap_web_key)
  const storeSecurity = useSettingsStore(s => s.mapCredentials.amap_security_code)
  const storeStyle = useSettingsStore(s => normalizeAmapStyle(s.settings.amap_style))
  const override = useMapConfigOverride()

  const amapWebKey = override?.amap_web_key || storeKey
  const amapSecurityCode = override?.amap_security_code || storeSecurity
  const amapStyle = normalizeAmapStyle(override?.amap_style || storeStyle)

  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<AMapNS | null>(null)
  const amapRef = useRef<AMapNS | null>(null)
  const markersRef = useRef<Map<string, AMapNS>>(new Map())
  const itemsRef = useRef<JourneyMapMarkerItem[]>([])
  const highlightedRef = useRef<string | null>(null)
  const overlaysRef = useRef<AMapNS[]>([])
  const onMarkerClickRef = useRef(onMarkerClick)
  onMarkerClickRef.current = onMarkerClick

  const setMarkerHighlight = useCallback((id: string | null, highlighted: boolean) => {
    const marker = id ? markersRef.current.get(id) : null
    const item = id ? itemsRef.current.find(i => i.id === id) : null
    if (!marker || !item) return
    marker.setContent(journeyMarkerSvg(item.dayColor, item.dayLabel, highlighted))
    marker.setzIndex?.(highlighted ? 1000 : 100)
  }, [])

  const highlightMarker = useCallback((id: string | null) => {
    const prev = highlightedRef.current
    highlightedRef.current = id
    if (prev && prev !== id) setMarkerHighlight(prev, false)
    if (id) setMarkerHighlight(id, true)
  }, [setMarkerHighlight])

  const focusMarker = useCallback((id: string) => {
    highlightMarker(id)
    const marker = markersRef.current.get(id)
    const map = mapRef.current
    if (!marker || !map) return
    const pos = marker.getPosition?.()
    if (!pos) return
    const zoom = Math.max(map.getZoom?.() ?? 12, 12)
    if (map.setZoomAndCenter) map.setZoomAndCenter(zoom, [pos.lng, pos.lat], false, 500)
    else map.setCenter([pos.lng, pos.lat])
  }, [highlightMarker])

  const invalidateSize = useCallback(() => {
    try { mapRef.current?.resize?.() } catch { /* map not ready */ }
  }, [])

  useImperativeHandle(ref, () => ({ highlightMarker, focusMarker, invalidateSize }), [highlightMarker, focusMarker, invalidateSize])

  useEffect(() => {
    if (!containerRef.current || !amapWebKey) return
    let cancelled = false

    if (amapSecurityCode) {
      (window as unknown as { _AMapSecurityConfig?: { securityJsCode: string } })._AMapSecurityConfig = {
        securityJsCode: amapSecurityCode,
      }
    }
    const securityCodeSet = amapSecurityCode || ''

    AMapLoader.load({
      key: amapWebKey,
      version: '2.0',
      plugins: [],
    }).then((AMap: AMapNS) => {
      if (cancelled || !containerRef.current) return
      amapRef.current = AMap

      if (mapRef.current) {
        mapRef.current.destroy?.()
        mapRef.current = null
      }
      markersRef.current.clear()
      overlaysRef.current = []

      const items = buildJourneyMarkerItems(entries)
      itemsRef.current = items

      const first = items[0]
      const defaultCenter = first ? toGcj(first.lat, first.lng) : toGcj(39.9042, 116.4074)
      const map = new AMap.Map(containerRef.current, {
        zoom: 10,
        center: defaultCenter,
        viewMode: '2D',
        scrollWheel: !!fullScreen,
      })
      mapRef.current = map
      applyAmapStyle(map, AMap, amapStyle)

      const allOverlays: AMapNS[] = []

      if (stableTrail.length > 1) {
        const path = stableTrail.map(p => toGcj(p.lat, p.lng))
        const line = new AMap.Polyline({
          path,
          strokeColor: '#6366f1',
          strokeWeight: 3,
          strokeOpacity: 0.4,
          strokeStyle: 'dashed',
          lineCap: 'round',
        })
        map.add(line)
        allOverlays.push(line)
      }

      if (!fullScreen && items.length > 1) {
        const path = items.map(i => toGcj(i.lat, i.lng))
        const line = new AMap.Polyline({
          path,
          strokeColor: dark ? '#71717A' : '#A1A1AA',
          strokeWeight: 1.5,
          strokeOpacity: 0.5,
          strokeStyle: 'dashed',
          lineCap: 'round',
          lineJoin: 'round',
        })
        map.add(line)
        allOverlays.push(line)
      }

      for (const item of items) {
        const pos = toGcj(item.lat, item.lng)
        const marker = new AMap.Marker({
          position: pos,
          content: journeyMarkerSvg(item.dayColor, item.dayLabel, false),
          offset: new AMap.Pixel(-MARKER_W / 2, -MARKER_H),
          title: item.label,
        })
        marker.on('click', () => onMarkerClickRef.current?.(item.id))
        map.add(marker)
        markersRef.current.set(item.id, marker)
        allOverlays.push(marker)
      }
      overlaysRef.current = allOverlays

      requestAnimationFrame(() => {
        if (cancelled || !mapRef.current) return
        try {
          map.resize?.()
          if (allOverlays.length > 0) {
            const pb = paddingBottom || 50
            map.setFitView(allOverlays, false, [50, 50, pb, 50])
          }
        } catch { /* ignore */ }
      })
    }).catch(err => console.error('[JourneyMapAmap] Failed to load:', err))

    return () => {
      cancelled = true
      if (mapRef.current) {
        mapRef.current.destroy?.()
        mapRef.current = null
      }
      markersRef.current.clear()
      overlaysRef.current = []
      try {
        const win = window as unknown as { _AMapSecurityConfig?: { securityJsCode: string } }
        if (win._AMapSecurityConfig?.securityJsCode === securityCodeSet) {
          delete win._AMapSecurityConfig
        }
      } catch { /* ignore */ }
    }
  }, [entries, stableTrail, dark, amapWebKey, amapSecurityCode, amapStyle, fullScreen, paddingBottom])

  useEffect(() => {
    if (!activeMarkerId || !mapRef.current) return
    const timer = setTimeout(() => focusMarker(activeMarkerId), 50)
    return () => clearTimeout(timer)
  }, [activeMarkerId, focusMarker])

  const zoomIn = () => {
    const map = mapRef.current
    if (!map) return
    map.setZoom((map.getZoom?.() ?? 10) + 1)
  }
  const zoomOut = () => {
    const map = mapRef.current
    if (!map) return
    map.setZoom((map.getZoom?.() ?? 10) - 1)
  }

  if (!amapWebKey) {
    return (
      <div
        className="flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-sm text-slate-500 p-4 text-center"
        style={{ height: height === 9999 ? '100%' : height, width: '100%' }}
      >
        {override ? 'Map unavailable' : 'Amap Web Key required — configure under Settings → Map'}
      </div>
    )
  }

  return (
    <div style={{ position: 'relative', height: height === 9999 ? '100%' : height, width: '100%', borderRadius: 'inherit', overflow: 'hidden' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      <div style={{ position: 'absolute', bottom: 12, right: 12, zIndex: 400, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <button
          type="button"
          onClick={zoomIn}
          style={{
            width: 32, height: 32, borderRadius: 8,
            background: dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.9)',
            backdropFilter: 'blur(8px)',
            border: `1px solid ${dark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)'}`,
            color: dark ? '#fff' : '#18181B',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', fontSize: 'calc(16px * var(--fs-scale-subtitle, 1))', fontWeight: 700, lineHeight: 1,
          }}
        >+</button>
        <button
          type="button"
          onClick={zoomOut}
          style={{
            width: 32, height: 32, borderRadius: 8,
            background: dark ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.9)',
            backdropFilter: 'blur(8px)',
            border: `1px solid ${dark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)'}`,
            color: dark ? '#fff' : '#18181B',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'pointer', fontSize: 'calc(16px * var(--fs-scale-subtitle, 1))', fontWeight: 700, lineHeight: 1,
          }}
        >−</button>
      </div>
    </div>
  )
})

export default JourneyMapAmap
