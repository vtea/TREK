import { wgs84ToGcj02 } from '@trek/shared'
import { getTransitMapSegments } from './transitGeometry'
import {
  buildItems,
  endpointMarkerHtml,
  type TransportItem,
} from './reservationsMapbox'
import type { Reservation } from '../../types'

const TRANSPORT_COLOR = '#3b82f6'

type AMapMap = {
  lngLatToContainer?: (lnglat: [number, number]) => { x: number; y: number }
  add: (overlay: unknown) => void
  remove: (overlay: unknown) => void
  on: (event: string, handler: () => void) => void
  off: (event: string, handler: () => void) => void
}

type AMapMarker = {
  setMap: (map: AMapMap | null) => void
  setContent?: (html: string | HTMLElement) => void
  on: (e: string, h: (ev: { originEvent?: Event }) => void) => void
}

type AMapPolyline = { setMap: (map: AMapMap | null) => void }

type AMapNS = {
  Marker: new (opts: { position: [number, number]; content?: HTMLElement; offset?: unknown; zIndex?: number }) => AMapMarker
  Polyline: new (opts: {
    path: [number, number][]
    strokeColor?: string
    strokeWeight?: number
    strokeOpacity?: number
    strokeStyle?: string
    lineJoin?: string
    lineCap?: string
    zIndex?: number
  }) => AMapPolyline
  Pixel: new (x: number, y: number) => unknown
}

export interface ReservationAmapOverlayOptions {
  showConnections: boolean
  showStats: boolean
  showEndpointLabels: boolean
  onEndpointClick?: (reservationId: number) => void
}

type EndpointMarkerEntry = {
  marker: AMapMarker
  item: TransportItem
  ep: { lat: number; lng: number; name: string; code?: string | null }
}

function toGcjPath(coords: [number, number][]): [number, number][] {
  return coords.map(([lat, lng]) => {
    const gcj = wgs84ToGcj02(lat, lng)
    return [gcj.lng, gcj.lat]
  })
}

function cleanName(name: string) {
  return name.replace(/\s*\([^)]*\)/g, '').trim()
}

function screenDistance(
  map: AMapMap,
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number | null {
  if (!map.lngLatToContainer) return null
  try {
    const pa = map.lngLatToContainer([a.lng, a.lat])
    const pb = map.lngLatToContainer([b.lng, b.lat])
    return Math.hypot(pa.x - pb.x, pa.y - pb.y)
  } catch {
    return null
  }
}

function lineFeatures(
  item: TransportItem,
  roadRoutes: Map<number, [number, number][]>,
): { path: [number, number][]; color: string; weight: number; opacity: number; dash?: number[] }[] {
  const transitSegs = item.type === 'transit' ? getTransitMapSegments(item.res) : []
  if (transitSegs.length > 0) {
    return transitSegs.map(seg => ({
      path: toGcjPath(seg.coords),
      color: seg.walk ? '#64748b' : (seg.color || '#7c3aed'),
      weight: seg.walk ? 3 : 3.5,
      opacity: 0.95,
      dash: seg.walk ? [2, 4] : undefined,
    }))
  }
  const road = roadRoutes.get(item.res.id)
  const lines = road && road.length >= 2 ? [road] : item.arcs
  const confirmed = item.res.status === 'confirmed'
  return lines.map(seg => ({
    path: toGcjPath(seg),
    color: TRANSPORT_COLOR,
    weight: 2.5,
    opacity: confirmed ? 0.75 : 0.55,
    dash: confirmed ? undefined : [6, 6],
  }))
}

export class ReservationAmapOverlay {
  private map: AMapMap
  private AMap: AMapNS
  private opts: ReservationAmapOverlayOptions
  private items: TransportItem[] = []
  private roadRoutes = new Map<number, [number, number][]>()
  private polylines: AMapPolyline[] = []
  private endpointEntries: EndpointMarkerEntry[] = []
  private rerender: () => void
  private destroyed = false

  constructor(map: AMapMap, AMap: AMapNS, opts: ReservationAmapOverlayOptions) {
    this.map = map
    this.AMap = AMap
    this.opts = opts
    this.rerender = () => { if (!this.destroyed) this.updateEndpointMarkers() }
    map.on('zoomend', this.rerender)
    map.on('moveend', this.rerender)
  }

  update(reservations: Reservation[], opts: ReservationAmapOverlayOptions, roadRoutes?: Map<number, [number, number][]>) {
    this.opts = opts
    this.items = buildItems(reservations)
    this.roadRoutes = roadRoutes ?? new Map()
    this.renderFull()
  }

  destroy() {
    this.destroyed = true
    this.map.off('zoomend', this.rerender)
    this.map.off('moveend', this.rerender)
    this.clearOverlays()
  }

  private clearOverlays() {
    this.polylines.forEach(p => p.setMap(null))
    this.polylines = []
    this.endpointEntries.forEach(e => e.marker.setMap(null))
    this.endpointEntries = []
  }

  private visibleItems() {
    return this.items.filter(item => {
      const dist = screenDistance(this.map, item.from, item.to)
      if (dist == null) return true
      const minPx = item.type === 'flight' ? 50 : item.type === 'cruise' ? 150 : item.type === 'car' ? 80 : 200
      return dist >= minPx
    })
  }

  private labelVisibleIds(visibleItems: TransportItem[]) {
    const labelVisibleIds = new Set<number>()
    for (const item of visibleItems) {
      const dist = screenDistance(this.map, item.from, item.to)
      if (dist == null) { labelVisibleIds.add(item.res.id); continue }
      const minPx = item.type === 'flight' ? 50 : item.type === 'cruise' ? 300 : item.type === 'car' ? 150 : item.type === 'transit' ? 900 : 400
      if (dist >= minPx) labelVisibleIds.add(item.res.id)
    }
    return labelVisibleIds
  }

  private renderFull() {
    this.clearOverlays()
    const show = this.opts.showConnections
    if (!show) return

    for (const item of this.items) {
      for (const feat of lineFeatures(item, this.roadRoutes)) {
        if (feat.path.length < 2) continue
        const casing = new this.AMap.Polyline({
          path: feat.path,
          strokeColor: '#ffffff',
          strokeWeight: feat.weight + 2.5,
          strokeOpacity: 0.85,
          lineJoin: 'round',
          lineCap: 'round',
          zIndex: 50,
        })
        casing.setMap(this.map)
        this.polylines.push(casing)
        const line = new this.AMap.Polyline({
          path: feat.path,
          strokeColor: feat.color,
          strokeWeight: feat.weight,
          strokeOpacity: feat.opacity,
          strokeStyle: feat.dash ? 'dashed' : 'solid',
          lineJoin: 'round',
          lineCap: 'round',
          zIndex: 51,
        })
        line.setMap(this.map)
        this.polylines.push(line)
      }
    }

    this.updateEndpointMarkers()
  }

  private updateEndpointMarkers() {
    this.endpointEntries.forEach(e => e.marker.setMap(null))
    this.endpointEntries = []

    const show = this.opts.showConnections
    if (!show) return

    const visibleItems = this.visibleItems()
    const labelVisibleIds = this.labelVisibleIds(visibleItems)

    for (const item of visibleItems) {
      const showLabel = this.opts.showEndpointLabels && labelVisibleIds.has(item.res.id)
      for (const ep of item.waypoints) {
        const [lng, lat] = toGcjPath([[ep.lat, ep.lng]])[0]!
        const label = showLabel ? (ep.code || cleanName(ep.name)) : null
        const el = document.createElement('div')
        el.innerHTML = endpointMarkerHtml(item.type, label)
        const node = (el.firstElementChild as HTMLElement | null) ?? el
        node.title = ep.name || ''
        if (this.opts.onEndpointClick) {
          node.addEventListener('click', (ev) => {
            ev.stopPropagation()
            this.opts.onEndpointClick?.(item.res.id)
          })
        }
        const marker = new this.AMap.Marker({
          position: [lng, lat],
          content: node,
          zIndex: 120,
        })
        marker.setMap(this.map)
        this.endpointEntries.push({ marker, item, ep })
      }
    }
  }
}
