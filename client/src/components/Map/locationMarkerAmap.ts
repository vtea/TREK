import { wgs84ToGcj02 } from '@trek/shared'
import type { GeoPosition } from '../../hooks/useGeolocation'

type AMapMap = {
  add: (overlay: unknown) => void
  remove: (overlay: unknown) => void
}

type AMapMarker = {
  setMap: (map: AMapMap | null) => void
  setPosition: (pos: [number, number]) => void
}

type AMapCircle = {
  setMap: (map: AMapMap | null) => void
  setCenter: (center: [number, number]) => void
  setRadius: (radius: number) => void
}

type AMapNS = {
  Marker: new (opts: { position: [number, number]; content?: HTMLElement; offset?: unknown; zIndex?: number }) => AMapMarker
  Circle: new (opts: {
    center: [number, number]
    radius: number
    strokeColor?: string
    strokeOpacity?: number
    strokeWeight?: number
    fillColor?: string
    fillOpacity?: number
    zIndex?: number
  }) => AMapCircle
  Pixel: new (x: number, y: number) => unknown
}

function buildLocationEl(): { root: HTMLDivElement; cone: HTMLDivElement } {
  const root = document.createElement('div')
  root.style.cssText = 'width:28px;height:28px;position:relative;pointer-events:none;'
  const pulse = document.createElement('div')
  pulse.style.cssText = `
    position:absolute;inset:-14px;border-radius:50%;
    background:#3b82f6;opacity:0.25;
    animation:trek-location-pulse 2s ease-out infinite;
  `
  const cone = document.createElement('div')
  cone.style.cssText = `
    position:absolute;left:50%;top:50%;width:60px;height:60px;
    transform:translate(-50%,-50%) rotate(0deg);
    background:conic-gradient(from -30deg, rgba(59,130,246,0) 0deg, rgba(59,130,246,0.35) 15deg, rgba(59,130,246,0) 60deg, rgba(59,130,246,0) 360deg);
    border-radius:50%;
    mask:radial-gradient(circle, transparent 12px, black 13px);
    -webkit-mask:radial-gradient(circle, transparent 12px, black 13px);
    transition:transform 0.12s ease-out;
    display:none;
  `
  const dot = document.createElement('div')
  dot.style.cssText = `
    position:absolute;left:50%;top:50%;
    transform:translate(-50%,-50%);
    width:18px;height:18px;border-radius:50%;
    background:#3b82f6;border:3px solid white;
    box-shadow:0 0 0 1px rgba(0,0,0,0.15), 0 2px 6px rgba(0,0,0,0.3);
  `
  root.appendChild(pulse)
  root.appendChild(cone)
  root.appendChild(dot)
  return { root, cone }
}

function ensurePulseStyle() {
  if (document.getElementById('trek-location-style')) return
  const s = document.createElement('style')
  s.id = 'trek-location-style'
  s.textContent = `
    @keyframes trek-location-pulse {
      0%   { transform: scale(0.6); opacity: 0.35; }
      70%  { transform: scale(1.6); opacity: 0; }
      100% { transform: scale(1.6); opacity: 0; }
    }
  `
  document.head.appendChild(s)
}

export interface LocationMarkerAmapHandle {
  update: (p: GeoPosition | null) => void
  destroy: () => void
}

export function attachLocationMarkerAmap(map: AMapMap, AMap: AMapNS): LocationMarkerAmapHandle {
  ensurePulseStyle()
  const { root, cone } = buildLocationEl()
  const marker = new AMap.Marker({
    position: [0, 0],
    content: root,
    offset: new AMap.Pixel(-14, -14),
    zIndex: 300,
  })
  const circle = new AMap.Circle({
    center: [0, 0],
    radius: 30,
    strokeColor: '#3b82f6',
    strokeOpacity: 0.35,
    strokeWeight: 1,
    fillColor: '#3b82f6',
    fillOpacity: 0.14,
    zIndex: 50,
  })

  return {
    update(p) {
      if (!p) {
        marker.setMap(null)
        circle.setMap(null)
        return
      }
      const gcj = wgs84ToGcj02(p.lat, p.lng)
      const pos: [number, number] = [gcj.lng, gcj.lat]
      marker.setPosition(pos)
      marker.setMap(map)
      circle.setCenter(pos)
      circle.setRadius(Math.max(p.accuracy ?? 30, 15))
      circle.setMap(map)
      if (p.heading != null && Number.isFinite(p.heading)) {
        cone.style.display = 'block'
        cone.style.transform = `translate(-50%,-50%) rotate(${p.heading}deg)`
      } else {
        cone.style.display = 'none'
      }
    },
    destroy() {
      marker.setMap(null)
      circle.setMap(null)
    },
  }
}
