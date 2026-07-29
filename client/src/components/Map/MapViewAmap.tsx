import { useEffect, useRef, useCallback, useMemo, useState } from 'react'
import AMapLoader from '@amap/amap-jsapi-loader'
import { wgs84ToGcj02, gcj02ToWgs84 } from '@trek/shared'
import { useSettingsStore } from '../../store/settingsStore'
import { useAuthStore } from '../../store/authStore'
import { getCached, isLoading, fetchPhoto, onThumbReady, getAllThumbs, canFetchPlacePhoto } from '../../services/photoService'
import { CATEGORY_ICON_MAP } from '../shared/categoryIcons'
import type { Place, Reservation } from '../../types'
import { type Poi } from './poiCategories'
import { buildPoiPopupHtml } from './placePopup'
import { createMarkerElement, createPoiMarkerElement, markerOuterSize } from './markerElements'
import { toCompassMap } from './amapCompassAdapter'
import type { CompassMap } from './MapCompassPill'
import { ReservationAmapOverlay } from './reservationsAmap'
import { attachLocationMarkerAmap, type LocationMarkerAmapHandle } from './locationMarkerAmap'
import { useTransportRoutes } from '../../hooks/useTransportRoutes'
import LocationButton from './LocationButton'
import { useGeolocation } from '../../hooks/useGeolocation'
import { applyAmapStyle, normalizeAmapStyle } from './amapStyles'
import { useMapConfigOverride } from './mapConfigOverride'
import { emptyTripCamera, resolveSettingsMapCamera } from '../../constants/mapDefaults'

type AMapMap = {
  setCenter: (center: [number, number]) => void
  setZoom: (z: number) => void
  getZoom: () => number
  getRotation?: () => number
  setRotation?: (rotation: number, immediately?: boolean, duration?: number) => void
  setPitch?: (pitch: number, immediately?: boolean, duration?: number) => void
  setZoomAndCenter?: (zoom: number, center: [number, number], immediately?: boolean, duration?: number) => void
  panBy?: (x: number, y: number, duration?: number) => void
  lngLatToContainer?: (lnglat: [number, number]) => { x: number; y: number }
  containerToLngLat?: (pixel: [number, number]) => { lat: number; lng: number }
  on: (event: string, handler: (...args: unknown[]) => void) => void
  off: (event: string, handler: (...args: unknown[]) => void) => void
  destroy: () => void
  add: (overlay: unknown) => void
  remove: (overlay: unknown) => void
  setFitView: (overlays?: unknown[], immediately?: boolean, avoid?: number[]) => void
  setBounds: (bounds: unknown, immediately?: boolean, avoid?: number[]) => void
  getBounds: () => { getSouthWest: () => { lat: number; lng: number }; getNorthEast: () => { lat: number; lng: number } }
  getContainer?: () => HTMLElement
}

type AMapMarker = {
  setMap: (map: AMapMap | null) => void
  on: (e: string, h: (...args: unknown[]) => void) => void
  setContent?: (html: string | HTMLElement) => void
  setPosition?: (pos: [number, number]) => void
  setOffset?: (offset: unknown) => void
}

type AMapPolyline = { setMap: (map: AMapMap | null) => void }

type AMapInfoWindow = { open: (map: AMapMap, pos: [number, number]) => void; close: () => void; setContent: (html: string) => void }

type AMapCluster = { setMap: (map: AMapMap | null) => void; setData?: (data: unknown[]) => void }

interface Props {
  places: Place[]
  dayPlaces?: Place[]
  route?: [number, number][][] | null
  routeSegments?: unknown[]
  selectedPlaceId?: number | null
  hoverDisabled?: boolean
  onMarkerClick?: (id: number) => void
  onMapClick?: (info: { latlng: { lat: number; lng: number } }) => void
  onMapContextMenu?: ((e: { latlng: { lat: number; lng: number }; originalEvent: MouseEvent | TouchEvent }) => void) | null
  center?: [number, number]
  zoom?: number
  fitKey?: number | string | null
  dayOrderMap?: Record<number, number[] | null>
  leftWidth?: number
  rightWidth?: number
  hasInspector?: boolean
  hasDayDetail?: boolean
  reservations?: Reservation[]
  visibleConnectionIds?: number[]
  showTransitRoutes?: boolean
  showReservationStats?: boolean
  onReservationClick?: (reservationId: number) => void
  pois?: Poi[]
  onPoiClick?: (poi: Poi) => void
  onViewportChange?: (bbox: { south: number; west: number; north: number; east: number }) => void
  onMapReady?: (map: CompassMap | null) => void
  /** Public/share mode: no GPS, no photo fetch, no context menu. */
  publicMode?: boolean
  /** Explicit fly-in request from the planner (lat/lng WGS-84 + monotonic seq). */
  flyToTarget?: { lat: number; lng: number; seq: number } | null
}

function toGcj(lat: number, lng: number): [number, number] {
  const gcj = wgs84ToGcj02(Number(lat), Number(lng))
  return [gcj.lng, gcj.lat]
}

function fromGcj(lat: number, lng: number): { lat: number; lng: number } {
  return gcj02ToWgs84(Number(lat), Number(lng))
}

function hasCoords(p: Place): p is Place & { lat: number; lng: number } {
  // Do not use Number(null) — that is 0 and would treat missing coords as Null Island.
  if (p.lat == null || p.lng == null || p.lat === ('' as unknown) || p.lng === ('' as unknown)) return false
  const lat = Number(p.lat)
  const lng = Number(p.lng)
  return Number.isFinite(lat) && Number.isFinite(lng)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AMapNS = any

function avoidPadding(
  leftWidth: number,
  rightWidth: number,
  hasInspector: boolean,
  hasDayDetail: boolean,
): number[] {
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768
  if (isMobile) return [40, 20, 40, 20]
  const top = 60
  const bottom = hasInspector ? 320 : hasDayDetail ? 280 : 60
  return [top, rightWidth + 40, bottom, leftWidth + 40]
}

export function MapViewAmap({
  places,
  dayPlaces = [],
  route,
  selectedPlaceId,
  hoverDisabled = false,
  onMarkerClick,
  onMapClick,
  onMapContextMenu,
  center,
  zoom,
  fitKey,
  dayOrderMap = {},
  leftWidth = 0,
  rightWidth = 0,
  hasInspector = false,
  hasDayDetail = false,
  reservations = [],
  visibleConnectionIds = [],
  showTransitRoutes = true,
  showReservationStats = false,
  onReservationClick,
  pois = [],
  onPoiClick,
  onViewportChange,
  onMapReady,
  publicMode = false,
  flyToTarget = null,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<AMapMap | null>(null)
  const amapRef = useRef<AMapNS | null>(null)
  const clusterRef = useRef<AMapCluster | null>(null)
  const polylinesRef = useRef<AMapPolyline[]>([])
  const gpxPolylinesRef = useRef<AMapPolyline[]>([])
  const poiMarkersRef = useRef<AMapMarker[]>([])
  const poiInfoRef = useRef<AMapInfoWindow | null>(null)
  const reservationOverlayRef = useRef<ReservationAmapOverlay | null>(null)
  const locationMarkerRef = useRef<LocationMarkerAmapHandle | null>(null)
  const onMapReadyRef = useRef(onMapReady)
  onMapReadyRef.current = onMapReady
  const onClickRefs = useRef({ marker: onMarkerClick, map: onMapClick, context: onMapContextMenu, poi: onPoiClick })
  onClickRefs.current = {
    marker: onMarkerClick,
    map: onMapClick,
    context: publicMode ? null : onMapContextMenu,
    poi: onPoiClick,
  }
  const hoverDisabledRef = useRef(hoverDisabled)
  hoverDisabledRef.current = hoverDisabled
  const onReservationClickRef = useRef(onReservationClick)
  onReservationClickRef.current = onReservationClick

  const [mapReady, setMapReady] = useState(false)
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>(getAllThumbs)
  const photoUrlsRef = useRef(photoUrls)
  photoUrlsRef.current = photoUrls
  const [hoverPlace, setHoverPlace] = useState<(Place & { category_color?: string | null; category_icon?: string | null; category_name?: string | null }) | null>(null)
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null)
  const hoverIdRef = useRef<number | null>(null)
  const camMovingRef = useRef(false)
  // Selection styling reads this ref so MarkerCluster is NOT rebuilt on every
  // place click (rebuild was racing setZoomAndCenter and cancelling the fly-in).
  const selectedPlaceIdRef = useRef(selectedPlaceId)
  selectedPlaceIdRef.current = selectedPlaceId
  const dayOrderMapRef = useRef(dayOrderMap)
  dayOrderMapRef.current = dayOrderMap
  const clusterDataRef = useRef<{ lnglat: number[]; weight: number; extData: Place }[]>([])

  const storeAmapWebKey = useSettingsStore(s => s.mapCredentials.amap_web_key)
  const storeAmapSecurityCode = useSettingsStore(s => s.mapCredentials.amap_security_code)
  const storeAmapStyle = useSettingsStore(s => normalizeAmapStyle(s.settings.amap_style))
  const override = useMapConfigOverride()
  const amapWebKey = override?.amap_web_key || storeAmapWebKey
  const amapSecurityCode = override?.amap_security_code || storeAmapSecurityCode
  const amapStyle = normalizeAmapStyle(override?.amap_style || storeAmapStyle)
  const amapStyleRef = useRef(amapStyle)
  amapStyleRef.current = amapStyle
  const showEndpointLabels = useSettingsStore(s => s.settings.map_booking_labels) === true
  const placesPhotosEnabled = useAuthStore(s => s.placesPhotosEnabled)
  const defaultLat = useSettingsStore(s => s.settings.default_lat)
  const defaultLng = useSettingsStore(s => s.settings.default_lng)
  const defaultZoomSetting = useSettingsStore(s => s.settings.default_zoom)

  const { position: userPosition, mode: trackingMode, error: trackingError, cycleMode: cycleTrackingMode, setMode: setTrackingMode } = useGeolocation()

  const paddingAvoid = useMemo(
    () => avoidPadding(leftWidth, rightWidth, hasInspector, hasDayDetail),
    [leftWidth, rightWidth, hasInspector, hasDayDetail],
  )

  const visibleReservations = useMemo(() => {
    const set = new Set(visibleConnectionIds || [])
    return reservations.filter(r => (r.type === 'transit' && showTransitRoutes) || set.has(r.id))
  }, [reservations, visibleConnectionIds, showTransitRoutes])
  const transportRoutes = useTransportRoutes(visibleReservations)

  const emitViewport = useCallback((map: AMapMap) => {
    if (!onViewportChange) return
    const bounds = map.getBounds()
    const sw = fromGcj(bounds.getSouthWest().lat, bounds.getSouthWest().lng)
    const ne = fromGcj(bounds.getNorthEast().lat, bounds.getNorthEast().lng)
    onViewportChange({ south: sw.lat, west: sw.lng, north: ne.lat, east: ne.lng })
  }, [onViewportChange])

  useEffect(() => { hoverIdRef.current = null; setHoverPlace(null); setHoverPos(null) }, [selectedPlaceId])

  useEffect(() => {
    if (!containerRef.current || !amapWebKey) return
    let cancelled = false

    if (amapSecurityCode) {
      (window as unknown as { _AMapSecurityConfig?: { securityJsCode: string } })._AMapSecurityConfig = {
        securityJsCode: amapSecurityCode,
      }
    }
    const securityCodeSet = amapSecurityCode || ''

    let domCleanup: (() => void) | undefined

    AMapLoader.load({
      key: amapWebKey,
      version: '2.0',
      plugins: ['AMap.Scale', 'AMap.ToolBar', 'AMap.MarkerCluster'],
    }).then((AMap: AMapNS) => {
      if (cancelled || !containerRef.current) return
      amapRef.current = AMap
      const settingsCamera = resolveSettingsMapCamera({
        default_lat: defaultLat,
        default_lng: defaultLng,
        default_zoom: defaultZoomSetting,
      })
      const empty = center
        ? emptyTripCamera(center, zoom ?? settingsCamera.zoom, {
          default_lat: defaultLat,
          default_lng: defaultLng,
          default_zoom: defaultZoomSetting,
        })
        : settingsCamera
      const defaultCenter = toGcj(empty.center[0], empty.center[1])
      const map = new AMap.Map(containerRef.current, {
        zoom: empty.zoom,
        center: defaultCenter,
        viewMode: '2D',
        rotateEnable: true,
      }) as AMapMap
      mapRef.current = map
      applyAmapStyle(map, AMap, amapStyleRef.current)
      setMapReady(true)
      onMapReadyRef.current?.(toCompassMap(map))

      map.on('click', (e: { lnglat: { lat: number; lng: number } }) => {
        onClickRefs.current.map?.({ latlng: fromGcj(e.lnglat.lat, e.lnglat.lng) })
      })
      map.on('rightclick', (e: { lnglat: { lat: number; lng: number }; originEvent: MouseEvent }) => {
        onClickRefs.current.context?.({ latlng: fromGcj(e.lnglat.lat, e.lnglat.lng), originalEvent: e.originEvent })
      })
      map.on('moveend', () => emitViewport(map))
      map.on('zoomend', () => emitViewport(map))
      map.on('movestart', () => {
        camMovingRef.current = true
        hoverIdRef.current = null
        setHoverPlace(null)
        setHoverPos(null)
        poiInfoRef.current?.close()
      })
      map.on('moveend', () => { camMovingRef.current = false })
      map.on('dragstart', () => {
        setTrackingMode(prev => prev === 'follow' ? 'show' : prev)
      })
      emitViewport(map)

      // Context menu: middle-click + long-press (mirrors MapViewGL)
      const canvas = map.getContainer?.() ?? containerRef.current
      let lastContextFire = 0
      const fireContext = (lngLat: { lat: number; lng: number }, originalEvent: MouseEvent | TouchEvent): boolean => {
        if (Date.now() - lastContextFire < 700) return false
        lastContextFire = Date.now()
        onClickRefs.current.context?.({ latlng: fromGcj(lngLat.lat, lngLat.lng), originalEvent })
        return true
      }
      let rightDownAt: { x: number; y: number } | null = null
      const onAuxDown = (ev: MouseEvent) => {
        if (ev.button === 2) { rightDownAt = { x: ev.clientX, y: ev.clientY }; return }
        if (ev.button !== 1) return
        ev.preventDefault()
        const rect = canvas.getBoundingClientRect()
        const lngLat = map.containerToLngLat?.([ev.clientX - rect.left, ev.clientY - rect.top])
        if (lngLat) fireContext({ lat: lngLat.lat, lng: lngLat.lng }, ev)
      }
      const onAuxClick = (ev: MouseEvent) => { if (ev.button === 1) ev.preventDefault() }
      const onContextMenu = (ev: MouseEvent) => {
        const down = rightDownAt
        rightDownAt = null
        if (down && Math.hypot(ev.clientX - down.x, ev.clientY - down.y) > 5) return
        ev.preventDefault()
        const rect = canvas.getBoundingClientRect()
        const lngLat = map.containerToLngLat?.([ev.clientX - rect.left, ev.clientY - rect.top])
        if (lngLat) fireContext({ lat: lngLat.lat, lng: lngLat.lng }, ev)
      }
      let lpTimer: number | null = null
      let lpStart: { x: number; y: number } | null = null
      let suppressNextClick = false
      const cancelLongPress = () => { if (lpTimer !== null) window.clearTimeout(lpTimer); lpTimer = null; lpStart = null }
      const onTouchStart = (ev: TouchEvent) => {
        suppressNextClick = false
        if (ev.touches.length !== 1) { cancelLongPress(); return }
        const t = ev.touches[0]
        lpStart = { x: t.clientX, y: t.clientY }
        lpTimer = window.setTimeout(() => {
          lpTimer = null
          if (!lpStart) return
          const rect = canvas.getBoundingClientRect()
          const lngLat = map.containerToLngLat?.([lpStart.x - rect.left, lpStart.y - rect.top])
          lpStart = null
          if (lngLat && fireContext({ lat: lngLat.lat, lng: lngLat.lng }, ev)) suppressNextClick = true
        }, 600)
      }
      const onTouchMove = (ev: TouchEvent) => {
        const t = ev.touches[0]
        if (lpStart && (!t || Math.hypot(t.clientX - lpStart.x, t.clientY - lpStart.y) > 10)) cancelLongPress()
      }
      canvas.addEventListener('mousedown', onAuxDown)
      canvas.addEventListener('auxclick', onAuxClick)
      canvas.addEventListener('contextmenu', onContextMenu)
      canvas.addEventListener('touchstart', onTouchStart, { passive: true })
      canvas.addEventListener('touchmove', onTouchMove, { passive: true })
      canvas.addEventListener('touchend', cancelLongPress)
      canvas.addEventListener('touchcancel', cancelLongPress)

      poiInfoRef.current = new AMap.InfoWindow({ isCustom: false, offset: new AMap.Pixel(0, -20) })

      domCleanup = () => {
        canvas.removeEventListener('mousedown', onAuxDown)
        canvas.removeEventListener('auxclick', onAuxClick)
        canvas.removeEventListener('contextmenu', onContextMenu)
        canvas.removeEventListener('touchstart', onTouchStart)
        canvas.removeEventListener('touchmove', onTouchMove)
        canvas.removeEventListener('touchend', cancelLongPress)
        canvas.removeEventListener('touchcancel', cancelLongPress)
      }
    }).catch(err => {
      console.error('[MapViewAmap] Failed to load Amap JS API:', err)
    })

    return () => {
      cancelled = true
      domCleanup?.()
      setMapReady(false)
      clusterRef.current?.setMap(null)
      clusterRef.current = null
      polylinesRef.current.forEach(p => p.setMap(null))
      gpxPolylinesRef.current.forEach(p => p.setMap(null))
      polylinesRef.current = []
      gpxPolylinesRef.current = []
      poiMarkersRef.current.forEach(m => m.setMap(null))
      poiMarkersRef.current = []
      reservationOverlayRef.current?.destroy()
      reservationOverlayRef.current = null
      locationMarkerRef.current?.destroy()
      locationMarkerRef.current = null
      poiInfoRef.current?.close()
      mapRef.current?.destroy()
      mapRef.current = null
      onMapReadyRef.current?.(null)
      try {
        const win = window as unknown as { _AMapSecurityConfig?: { securityJsCode: string } }
        if (win._AMapSecurityConfig?.securityJsCode === securityCodeSet) {
          delete win._AMapSecurityConfig
        }
      } catch { /* ignore */ }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amapWebKey, amapSecurityCode])

  useEffect(() => {
    if (!mapRef.current || !amapRef.current) return
    applyAmapStyle(mapRef.current, amapRef.current, amapStyle)
  }, [amapStyle])

  // Photo loading
  const pendingThumbsRef = useRef<Record<string, string>>({})
  const thumbRafRef = useRef<number | null>(null)
  const placeIds = useMemo(() => places.map(p => p.id).join(','), [places])
  useEffect(() => {
    if (publicMode || !places.length) return
    const cleanups: (() => void)[] = []
    const setThumb = (cacheKey: string, thumb: string) => {
      pendingThumbsRef.current[cacheKey] = thumb
      if (thumbRafRef.current !== null) return
      thumbRafRef.current = requestAnimationFrame(() => {
        thumbRafRef.current = null
        const pending = pendingThumbsRef.current
        pendingThumbsRef.current = {}
        setPhotoUrls(prev => {
          const hasChange = Object.entries(pending).some(([k, v]) => prev[k] !== v)
          return hasChange ? { ...prev, ...pending } : prev
        })
      })
    }
    for (const place of places) {
      const cacheKey = place.google_place_id || place.osm_id || `${place.lat},${place.lng}`
      if (!cacheKey) continue
      const cached = getCached(cacheKey)
      if (cached?.thumbDataUrl) { setThumb(cacheKey, cached.thumbDataUrl); continue }
      cleanups.push(onThumbReady(cacheKey, thumb => setThumb(cacheKey, thumb)))
      if (!cached && !isLoading(cacheKey)) {
        const photoId =
          (place.image_url?.startsWith('/api/maps/place-photo/') ? place.image_url : null)
          || place.google_place_id
          || place.osm_id
          || place.image_url
        const resolvedId = photoId || (place.lat && place.lng ? `coords:${place.lat}:${place.lng}` : null)
        if (resolvedId && canFetchPlacePhoto(resolvedId, placesPhotosEnabled)) {
          fetchPhoto(cacheKey, resolvedId, place.lat, place.lng, place.name)
        }
      }
    }
    return () => {
      cleanups.forEach(fn => fn())
      if (thumbRafRef.current !== null) { cancelAnimationFrame(thumbRafRef.current); thumbRafRef.current = null }
    }
  }, [placeIds, placesPhotosEnabled, publicMode]) // eslint-disable-line react-hooks/exhaustive-deps

  // Clustered place markers — rebuild on place/data changes only, not on selection.
  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!map || !AMap || !mapReady) return

    clusterRef.current?.setMap(null)
    clusterRef.current = null

    const validPlaces = places.filter(hasCoords)
    if (validPlaces.length === 0) {
      clusterDataRef.current = []
      return
    }

    const clusterData = validPlaces.map(place => {
      const [lng, lat] = toGcj(Number(place.lat), Number(place.lng))
      return { lnglat: [lng, lat], weight: 1, extData: place }
    })
    clusterDataRef.current = clusterData

    const cluster = new AMap.MarkerCluster(map, clusterData, {
      gridSize: 60,
      renderClusterMarker: (ctx: { count: number; marker: AMapMarker }) => {
        const div = document.createElement('div')
        div.innerHTML = `<div style="width:36px;height:36px;border-radius:50%;background:rgba(37,99,235,0.92);color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;border:2.5px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.25);font-family:var(--font-system);">${ctx.count}</div>`
        ctx.marker.setContent?.(div)
      },
      renderMarker: (ctx: { data: { extData: Place }[]; marker: AMapMarker }) => {
        const place = ctx.data[0]?.extData as Place & { category_color?: string; category_icon?: string }
        if (!place || !hasCoords(place)) return
        const orderNumbers = dayOrderMapRef.current[place.id] ?? null
        const pck = place.google_place_id || place.osm_id || `${place.lat},${place.lng}`
        const photoUrl = (pck && photoUrlsRef.current[pck]) || place.image_url || null
        const selected = place.id === selectedPlaceIdRef.current
        const el = createMarkerElement(place, photoUrl, orderNumbers, selected)
        const outer = markerOuterSize(selected)
        el.addEventListener('click', (ev) => {
          ev.stopPropagation()
          hoverIdRef.current = null
          setHoverPlace(null)
          setHoverPos(null)
          onClickRefs.current.marker?.(place.id)
        })
        if (!hoverDisabledRef.current) {
          el.addEventListener('mouseenter', (ev) => {
            if (camMovingRef.current) return
            hoverIdRef.current = place.id
            setHoverPlace(place)
            setHoverPos({ x: ev.clientX, y: ev.clientY })
          })
          el.addEventListener('mousemove', (ev) => {
            if (hoverIdRef.current === place.id) setHoverPos({ x: ev.clientX, y: ev.clientY })
          })
          el.addEventListener('mouseleave', () => {
            if (hoverIdRef.current === place.id) { hoverIdRef.current = null; setHoverPlace(null); setHoverPos(null) }
          })
        }
        ctx.marker.setContent?.(el)
        ctx.marker.setOffset?.(new AMap.Pixel(-outer / 2, -outer / 2))
      },
    }) as AMapCluster
    clusterRef.current = cluster
  }, [places, dayOrderMap, mapReady, hoverDisabled, photoUrls])

  // Refresh marker chrome when selection changes without tearing down the cluster.
  // Deferred so it cannot steal the camera from flyToTarget below.
  useEffect(() => {
    const cluster = clusterRef.current
    if (!cluster?.setData || clusterDataRef.current.length === 0) return
    const timer = window.setTimeout(() => {
      try { cluster.setData?.(clusterDataRef.current) } catch { /* noop */ }
    }, 600)
    return () => window.clearTimeout(timer)
  }, [selectedPlaceId])

  // POI explore markers
  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!map || !AMap || !mapReady) return
    poiInfoRef.current?.close()
    poiMarkersRef.current.forEach(m => m.setMap(null))
    poiMarkersRef.current = []

    for (const poi of pois as Poi[]) {
      const [lng, lat] = toGcj(poi.lat, poi.lng)
      const el = createPoiMarkerElement(poi.category)
      el.addEventListener('mouseenter', () => {
        poiInfoRef.current?.setContent(buildPoiPopupHtml(poi))
        poiInfoRef.current?.open(map, [lng, lat])
      })
      el.addEventListener('mouseleave', () => { poiInfoRef.current?.close() })
      el.addEventListener('click', (ev) => { ev.stopPropagation(); onClickRefs.current.poi?.(poi) })
      const marker = new AMap.Marker({ position: [lng, lat], content: el, offset: new AMap.Pixel(-13, -13), zIndex: 90 }) as AMapMarker
      marker.setMap(map)
      poiMarkersRef.current.push(marker)
    }
  }, [pois, mapReady])

  // Route polylines (double-layer)
  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!map || !AMap) return
    polylinesRef.current.forEach(p => p.setMap(null))
    polylinesRef.current = []
    if (!route?.length) return
    for (const segment of route) {
      if (segment.length < 2) continue
      const path = segment.map(([lat, lng]) => toGcj(lat, lng))
      const casing = new AMap.Polyline({ path, strokeColor: '#1e3a8a', strokeWeight: 7, strokeOpacity: 0.55, lineJoin: 'round', lineCap: 'round', zIndex: 40 }) as AMapPolyline
      casing.setMap(map)
      polylinesRef.current.push(casing)
      const core = new AMap.Polyline({ path, strokeColor: '#2563eb', strokeWeight: 4, strokeOpacity: 0.85, lineJoin: 'round', lineCap: 'round', zIndex: 41 }) as AMapPolyline
      core.setMap(map)
      polylinesRef.current.push(core)
    }
  }, [route, mapReady])

  // GPX / route_geometry
  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!map || !AMap) return
    gpxPolylinesRef.current.forEach(p => p.setMap(null))
    gpxPolylinesRef.current = []
    for (const place of places) {
      if (!place.route_geometry) continue
      try {
        const coords = JSON.parse(place.route_geometry) as [number, number][]
        if (!coords || coords.length < 2) continue
        const path = coords.map(([lat, lng]) => toGcj(lat, lng))
        const color = (place as Place & { category_color?: string }).category_color || '#3b82f6'
        const line = new AMap.Polyline({ path, strokeColor: color, strokeWeight: 3, strokeOpacity: 0.8, zIndex: 35 }) as AMapPolyline
        line.setMap(map)
        gpxPolylinesRef.current.push(line)
      } catch { /* invalid geometry */ }
    }
  }, [places, mapReady])

  // Reservation overlay
  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!map || !AMap || !mapReady) return
    if (!reservationOverlayRef.current) {
      reservationOverlayRef.current = new ReservationAmapOverlay(map, AMap, {
        showConnections: true,
        showStats: showReservationStats,
        showEndpointLabels,
        onEndpointClick: (id) => onReservationClickRef.current?.(id),
      })
    }
    reservationOverlayRef.current.update(visibleReservations, {
      showConnections: true,
      showStats: showReservationStats,
      showEndpointLabels,
      onEndpointClick: (id) => onReservationClickRef.current?.(id),
    }, transportRoutes)
  }, [visibleReservations, transportRoutes, showReservationStats, showEndpointLabels, mapReady])

  // Geolocation follow mode
  useEffect(() => {
    const map = mapRef.current
    const AMap = amapRef.current
    if (!map || !AMap) return
    if (trackingMode === 'off') {
      locationMarkerRef.current?.update(null)
      return
    }
    if (!locationMarkerRef.current) {
      locationMarkerRef.current = attachLocationMarkerAmap(map, AMap)
    }
    locationMarkerRef.current.update(userPosition)
    if (trackingMode === 'follow' && userPosition) {
      const [lng, lat] = toGcj(userPosition.lat, userPosition.lng)
      map.setZoomAndCenter?.(Math.max(map.getZoom(), 16), [lng, lat], false, 350)
      if (userPosition.heading != null) map.setRotation?.(userPosition.heading, false, 350)
    }
  }, [userPosition, trackingMode, mapReady])

  // fitKey
  const prevFitKey = useRef<number | string | null>(-1)
  useEffect(() => {
    if (fitKey == null || fitKey === prevFitKey.current) return
    const map = mapRef.current
    const AMap = amapRef.current
    if (!map || !AMap || !mapReady) return
    prevFitKey.current = fitKey
    const target = dayPlaces.length > 0 ? dayPlaces : places
    const valid = target.filter(hasCoords)
    if (valid.length === 0) return
    let minLng = Infinity
    let minLat = Infinity
    let maxLng = -Infinity
    let maxLat = -Infinity
    for (const p of valid) {
      const [lng, lat] = toGcj(p.lat, p.lng)
      minLng = Math.min(minLng, lng)
      minLat = Math.min(minLat, lat)
      maxLng = Math.max(maxLng, lng)
      maxLat = Math.max(maxLat, lat)
    }
    map.setBounds(new AMap.Bounds([minLng, minLat], [maxLng, maxLat]), false, paddingAvoid)
  }, [fitKey, mapReady]) // eslint-disable-line react-hooks/exhaustive-deps

  // Explicit fly-in from the planner. Center on the place (same GCJ path as markers),
  // then shift the camera with lngLat↔container projection so the pin sits in the
  // *visible* area — never panBy after setZoomAndCenter (wrong sign/magnitude looked
  // like “wrong coordinates”).
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady || !flyToTarget) return
    const lat = Number(flyToTarget.lat)
    const lng = Number(flyToTarget.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return
    const [gcjLng, gcjLat] = toGcj(lat, lng)
    const zoom = Math.max(Number(map.getZoom()) || 0, 15)
    // avoid: [top, right, bottom, left] — match Leaflet SelectionController offsets
    const [padTop, padRight, padBottom, padLeft] = avoidPadding(
      leftWidth, rightWidth, !!hasInspector, !!hasDayDetail,
    )
    const offsetX = (padRight - padLeft) / 2
    const offsetY = (padBottom - padTop) / 2
    try {
      map.setZoom(zoom)
      if (
        (offsetX !== 0 || offsetY !== 0)
        && typeof map.lngLatToContainer === 'function'
        && typeof map.containerToLngLat === 'function'
      ) {
        const px = map.lngLatToContainer([gcjLng, gcjLat])
        const adj = map.containerToLngLat([px.x + offsetX, px.y + offsetY]) as {
          lng?: number
          lat?: number
          getLng?: () => number
          getLat?: () => number
        }
        const adjLng = Number(adj?.lng ?? adj?.getLng?.())
        const adjLat = Number(adj?.lat ?? adj?.getLat?.())
        if (Number.isFinite(adjLng) && Number.isFinite(adjLat)) {
          map.setCenter([adjLng, adjLat])
        } else {
          map.setCenter([gcjLng, gcjLat])
        }
      } else if (typeof map.setZoomAndCenter === 'function') {
        map.setZoomAndCenter(zoom, [gcjLng, gcjLat], true)
      } else {
        map.setCenter([gcjLng, gcjLat])
      }
    } catch {
      try {
        map.setZoom(zoom)
        map.setCenter([gcjLng, gcjLat])
      } catch { /* noop */ }
    }
  }, [flyToTarget?.seq, mapReady]) // eslint-disable-line react-hooks/exhaustive-deps

  // External center/zoom — only apply when numeric values actually change after
  // the first seed. Skip the first run so we never yank the camera after init /
  // place-framing / selected-place flyTo (TripPlanner must not pass live settings
  // center here; settings preview still can).
  const prevCenterRef = useRef<[number, number] | null>(null)
  const prevZoomRef = useRef<number | null | undefined>(undefined)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !center) return
    const previous = prevCenterRef.current
    prevCenterRef.current = [center[0], center[1]]
    const zoomChanged = prevZoomRef.current !== zoom
    if (prevZoomRef.current === undefined) prevZoomRef.current = zoom
    // First observation: seed refs only (map was already built with this camera).
    if (!previous) {
      prevZoomRef.current = zoom
      return
    }
    const centerChanged = previous[0] !== center[0] || previous[1] !== center[1]
    if (!centerChanged && !zoomChanged) return
    if (centerChanged) {
      map.setCenter(toGcj(center[0], center[1]))
    }
    if (zoomChanged && zoom != null) {
      map.setZoom(zoom)
      prevZoomRef.current = zoom
    } else if (zoomChanged) {
      prevZoomRef.current = zoom
    }
  }, [center?.[0], center?.[1], zoom]) // eslint-disable-line react-hooks/exhaustive-deps

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768
  const buttonBottom = isMobile
    ? 'calc(var(--bottom-nav-h, 84px) + 20px + var(--day-panel-h, 0px) + 12px)'
    : 'calc(var(--bottom-nav-h, 84px) + 12px)'
  const HoverIcon = (hoverPlace?.category_icon && CATEGORY_ICON_MAP[hoverPlace.category_icon]) || CATEGORY_ICON_MAP['MapPin']

  if (!amapWebKey) {
    return (
      <div className="flex items-center justify-center h-full bg-slate-100 dark:bg-slate-800 text-sm text-slate-500 p-4 text-center">
        {override
          ? 'Map unavailable'
          : 'Amap Web Key required — configure under Settings → Map'}
      </div>
    )
  }

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full" />
      {isMobile && !publicMode && (
        <LocationButton
          mode={trackingMode}
          error={trackingError}
          onClick={cycleTrackingMode}
          bottomOffset={buttonBottom as unknown as number}
        />
      )}
      {!hoverDisabled && hoverPlace && hoverPos && !isMobile && (
        <div data-testid="tooltip" style={{
          position: 'fixed',
          left: hoverPos.x + 14,
          top: hoverPos.y - 10,
          zIndex: 9999,
          pointerEvents: 'none',
          background: 'white',
          borderRadius: 8,
          boxShadow: '0 2px 10px rgba(0,0,0,0.15)',
          padding: '6px 10px',
          fontFamily: 'var(--font-system)',
          maxWidth: 220,
          whiteSpace: 'nowrap',
        }}>
          <div style={{ fontWeight: 600, fontSize: 12, color: '#111827', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {hoverPlace.name}
          </div>
          {hoverPlace.category_name && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 3, marginTop: 1 }}>
              <HoverIcon size={10} style={{ color: hoverPlace.category_color || '#6b7280', flexShrink: 0 }} />
              <span style={{ fontSize: 11, color: '#6b7280' }}>{hoverPlace.category_name}</span>
            </div>
          )}
          {hoverPlace.address && (
            <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {hoverPlace.address}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default MapViewAmap
