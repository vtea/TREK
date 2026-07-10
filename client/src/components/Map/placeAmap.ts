import { wgs84ToGcj02 } from '@trek/shared'
import type { AssignmentPlace, Place } from '../../types'

type PlaceLike = Pick<Place | AssignmentPlace, 'name' | 'lat' | 'lng'>

function toGcj(lat: number, lng: number): { lat: number; lng: number } {
  return wgs84ToGcj02(lat, lng)
}

function parseCoord(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

/** Single-place deep link for opening in the Amap app / web. */
export function getAmapUrlForPlace(place: PlaceLike | null | undefined): string | null {
  if (!place) return null
  const lat = parseCoord(place.lat)
  const lng = parseCoord(place.lng)
  const name = place.name?.trim() || ''
  if (lat != null && lng != null) {
    const gcj = toGcj(lat, lng)
    return `https://uri.amap.com/marker?position=${gcj.lng},${gcj.lat}&name=${encodeURIComponent(name)}`
  }
  // Same fallback as OpenStreetMap: name search when the place has no coordinates.
  if (name) {
    return `https://uri.amap.com/search?keyword=${encodeURIComponent(name)}&view=map&callnative=1`
  }
  return null
}

/** Build an Amap navigation URL for external opening (WGS84 in → GCJ-02 out). */
export function generateAmapUrl(places: { lat: number; lng: number; name?: string }[]): string | null {
  const valid = places
    .map(p => {
      const lat = parseCoord(p.lat)
      const lng = parseCoord(p.lng)
      return lat != null && lng != null ? { lat, lng, name: p.name } : null
    })
    .filter((p): p is { lat: number; lng: number; name?: string } => p != null)
  if (valid.length === 0) return null
  if (valid.length === 1) {
    const { lat, lng } = toGcj(valid[0].lat, valid[0].lng)
    return `https://uri.amap.com/marker?position=${lng},${lat}&name=${encodeURIComponent(valid[0].name || '')}`
  }
  const fromGcj = toGcj(valid[0].lat, valid[0].lng)
  const toGcjPt = toGcj(valid[valid.length - 1].lat, valid[valid.length - 1].lng)
  return `https://uri.amap.com/navigation?from=${fromGcj.lng},${fromGcj.lat}&to=${toGcjPt.lng},${toGcjPt.lat}&mode=car&callnative=1`
}
