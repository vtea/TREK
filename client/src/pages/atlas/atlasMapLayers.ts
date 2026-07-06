import { escapeHtml, getLocaleForLanguage } from '@trek/shared'
import { A2_TO_A3, type AtlasData, type AtlasCountry } from './atlasModel'
import type { VisitedRegionEntry } from './atlasMapTypes'
import type { GeoJsonFeatureCollection } from '../../types'
import type { TranslationFn } from '../../types'

export const ATLAS_MIN_ZOOM = 3
export const ATLAS_MAX_ZOOM = 18
export const ATLAS_CITY_ZOOM = 12

/** Country fill opacity — fades as zoom increases; invisible at city level. */
export function atlasCountryFillOpacity(visited: boolean, zoom: number): number {
  if (!visited) return zoom >= 10 ? 0 : zoom >= 5 ? 0.06 : 0.22
  if (zoom >= 10) return 0
  if (zoom >= 7) return 0.12
  if (zoom >= 5) return 0.22
  return 0.45
}

/** Region fill opacity — lighter tint at high zoom, stroke carries the cue. */
export function atlasRegionFillOpacity(visited: boolean, zoom: number): number {
  if (!visited) return zoom >= 10 ? 0 : 0.02
  if (zoom >= 10) return 0.10
  if (zoom >= 7) return 0.18
  return 0.35
}

/** Region stroke weight — slightly bolder at city zoom when visited. */
export function atlasRegionStrokeWeight(visited: boolean, zoom: number): number {
  if (!visited) return 1
  return zoom >= 10 ? 1.5 : 1.2
}

export const VISITED_COLORS = [
  '#6366f1', '#ec4899', '#14b8a6', '#f97316', '#8b5cf6', '#ef4444', '#3b82f6', '#22c55e',
  '#06b6d4', '#f43f5e', '#a855f7', '#10b981', '#0ea5e9', '#e11d48', '#0d9488', '#7c3aed',
  '#2563eb', '#dc2626', '#059669', '#d946ef',
] as const

const A3_TO_A2 = new Map<string, string>(Object.entries(A2_TO_A3).map(([a2, a3]) => [a3, a2]))

export function getCountryA3(feature: GeoJSON.Feature): string {
  const p = feature.properties as Record<string, string> | undefined
  return p?.ADM0_A3 || p?.ISO_A3 || p?.['ISO3166-1-Alpha-3'] || String(feature.id || '')
}

export function buildVisitedA3Set(data: AtlasData | null): Set<string> {
  return new Set((data?.countries || []).map(c => A2_TO_A3[c.code]).filter(Boolean))
}

export function buildCountryMap(data: AtlasData | null): Record<string, AtlasCountry> {
  const countryMap: Record<string, AtlasCountry> = {}
  data?.countries.forEach(c => {
    if (A2_TO_A3[c.code]) countryMap[A2_TO_A3[c.code]] = c
  })
  return countryMap
}

export function buildColorMap(visitedA3: Set<string>): Record<string, string> {
  const colorMap: Record<string, string> = {}
  ;[...visitedA3].forEach((a3, i) => { colorMap[a3] = VISITED_COLORS[i % VISITED_COLORS.length] })
  return colorMap
}

export function colorForA3(a3: string, colorMap: Record<string, string>): string {
  return colorMap[a3] || VISITED_COLORS[0]
}

export function resolveCountryA2FromFeature(feature: GeoJSON.Feature): string | null {
  const a3 = getCountryA3(feature)
  const p = feature.properties as Record<string, string> | undefined
  const isoA2 = p?.ISO_A2
  if (A3_TO_A2.has(a3)) return A3_TO_A2.get(a3)!
  return isoA2 && isoA2 !== '-99' ? isoA2 : null
}

function pointInRing(lng: number, lat: number, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1]
    const xj = ring[j][0], yj = ring[j][1]
    if (((yi > lat) !== (yj > lat)) && (lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi)) {
      inside = !inside
    }
  }
  return inside
}

export function pointInGeometry(
  lng: number,
  lat: number,
  geom: GeoJSON.Geometry,
): boolean {
  if (geom.type === 'Polygon') {
    const poly = geom.coordinates as number[][][]
    if (!pointInRing(lng, lat, poly[0])) return false
    for (let h = 1; h < poly.length; h++) {
      if (pointInRing(lng, lat, poly[h])) return false
    }
    return true
  }
  if (geom.type === 'MultiPolygon') {
    for (const poly of geom.coordinates as number[][][][]) {
      if (!pointInRing(lng, lat, poly[0])) continue
      let inHole = false
      for (let h = 1; h < poly.length; h++) {
        if (pointInRing(lng, lat, poly[h])) { inHole = true; break }
      }
      if (!inHole) return true
    }
  }
  return false
}

export function resolveCountryA2FromCoords(
  lat: number,
  lng: number,
  geoData: GeoJsonFeatureCollection,
): string | null {
  for (const f of geoData.features) {
    const feature = f as GeoJSON.Feature
    if (!feature.geometry) continue
    if (pointInGeometry(lng, lat, feature.geometry)) {
      return resolveCountryA2FromFeature(feature)
    }
  }
  return null
}

/** Extract ISO A2 region from navigator.language (e.g. zh-CN → CN). */
export function countryA2FromBrowserLocale(geoData?: GeoJsonFeatureCollection | null): string | null {
  const lang = typeof navigator !== 'undefined' ? navigator.language : ''
  const match = lang.match(/[-_]([A-Za-z]{2})$/)
  if (!match) return null
  const code = match[1].toUpperCase()
  if (!geoData) return code
  for (const f of geoData.features) {
    const a2 = resolveCountryA2FromFeature(f as GeoJSON.Feature)
    if (a2 === code) return code
  }
  return null
}

export function buildA2ColorMap(data: AtlasData | null): Record<string, string> {
  const colorMap = buildColorMap(buildVisitedA3Set(data))
  const a2ColorMap: Record<string, string> = {}
  data?.countries.forEach(c => {
    const a3 = A2_TO_A3[c.code]
    if (a3 && colorMap[a3]) a2ColorMap[c.code] = colorMap[a3]
  })
  return a2ColorMap
}

export function buildRegionVisitContext(visitedRegions: Record<string, VisitedRegionEntry[]>) {
  const visitedRegionCodes = new Set<string>()
  const visitedRegionNamesByCountry = new Map<string, Set<string>>()
  const regionPlaceCounts: Record<string, number> = {}
  for (const [countryCode, regions] of Object.entries(visitedRegions)) {
    const names = new Set<string>()
    for (const r of regions) {
      if (r.code) visitedRegionCodes.add(r.code)
      names.add(r.name.toLowerCase())
      if (r.code) regionPlaceCounts[r.code] = r.placeCount
      regionPlaceCounts[`${countryCode}:${r.name.toLowerCase()}`] = r.placeCount
    }
    visitedRegionNamesByCountry.set(countryCode, names)
  }
  return { visitedRegionCodes, visitedRegionNamesByCountry, regionPlaceCounts }
}

export function isVisitedRegionFeature(
  feature: GeoJSON.Feature,
  visitedRegionCodes: Set<string>,
  visitedRegionNamesByCountry: Map<string, Set<string>>,
): boolean {
  const p = feature.properties as Record<string, string> | undefined
  const regionCode = p?.iso_3166_2
  if (regionCode && visitedRegionCodes.has(regionCode)) return true
  const countryA2 = (p?.iso_a2 || '').toUpperCase()
  const countryNames = visitedRegionNamesByCountry.get(countryA2)
  if (!countryNames) return false
  const name = (p?.name || '').toLowerCase()
  if (countryNames.has(name)) return true
  const nameEn = (p?.name_en || '').toLowerCase()
  if (nameEn && countryNames.has(nameEn)) return true
  return false
}

export function findVisitedRegionEntry(
  visitedRegions: Record<string, VisitedRegionEntry[]>,
  countryA2: string,
  regionCode: string,
  regionNameEn: string,
): VisitedRegionEntry | undefined {
  return visitedRegions[countryA2]?.find(r =>
    r.code === regionCode || r.name.toLowerCase() === regionNameEn.toLowerCase(),
  )
}

export function mergeRegionFeatures(
  regionGeoCache: Record<string, GeoJsonFeatureCollection>,
): GeoJSON.FeatureCollection {
  const allFeatures: GeoJSON.Feature[] = []
  for (const geo of Object.values(regionGeoCache)) {
    for (const f of geo.features) allFeatures.push(f as GeoJSON.Feature)
  }
  return { type: 'FeatureCollection', features: allFeatures }
}

export function enrichCountryGeoJson(
  geoData: GeoJsonFeatureCollection,
  data: AtlasData | null,
  dark: boolean,
): GeoJSON.FeatureCollection {
  const visitedA3 = buildVisitedA3Set(data)
  const colorMap = buildColorMap(visitedA3)
  const countryMap = buildCountryMap(data)

  return {
    type: 'FeatureCollection',
    features: geoData.features.map(f => {
      const feature = f as GeoJSON.Feature
      const a3 = getCountryA3(feature)
      const visited = visitedA3.has(a3)
      const c = countryMap[a3]
      const countryCode = c?.code || resolveCountryA2FromFeature(feature)
      return {
        ...feature,
        properties: {
          ...(feature.properties as object),
          atlas_a3: a3,
          atlas_visited: visited,
          atlas_fill: visited ? colorForA3(a3, colorMap) : (dark ? '#1e1e2e' : '#e2e8f0'),
          atlas_fill_opacity: visited ? 0.45 : 0.22,
          atlas_stroke: dark ? '#333' : '#cbd5e1',
          atlas_country_code: countryCode || '',
          atlas_trip_count: c?.tripCount ?? 0,
          atlas_place_count: c?.placeCount ?? 0,
        },
      }
    }),
  }
}

export function enrichRegionGeoJson(
  merged: GeoJSON.FeatureCollection,
  data: AtlasData | null,
  visitedRegions: Record<string, VisitedRegionEntry[]>,
  dark: boolean,
): GeoJSON.FeatureCollection {
  const { visitedRegionCodes, visitedRegionNamesByCountry, regionPlaceCounts } = buildRegionVisitContext(visitedRegions)
  const a2ColorMap = buildA2ColorMap(data)

  return {
    type: 'FeatureCollection',
    features: merged.features.map(f => {
      const p = f.properties as Record<string, string> | undefined
      const countryA2 = (p?.iso_a2 || '').toUpperCase()
      const visited = isVisitedRegionFeature(f, visitedRegionCodes, visitedRegionNamesByCountry)
      const regionName = p?.name || ''
      const regionNameEn = p?.name_en || ''
      const regionCode = p?.iso_3166_2 || ''
      const count = regionPlaceCounts[regionCode]
        || regionPlaceCounts[`${countryA2}:${regionName.toLowerCase()}`]
        || regionPlaceCounts[`${countryA2}:${regionNameEn.toLowerCase()}`]
        || 0
      return {
        ...f,
        properties: {
          ...p,
          atlas_visited: visited,
          atlas_fill: visited ? (a2ColorMap[countryA2] || '#6366f1') : (dark ? '#ffffff' : '#000000'),
          atlas_fill_opacity: visited ? 0.35 : 0.02,
          atlas_stroke: visited ? (dark ? '#888' : '#64748b') : (dark ? '#555' : '#94a3b8'),
          atlas_stroke_weight: visited ? 1.2 : 1,
          atlas_region_count: count,
        },
      }
    }),
  }
}

export function formatAtlasDate(d: string | null | undefined, language: string): string {
  if (!d) return '—'
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return '—'
  return dt.toLocaleDateString(getLocaleForLanguage(language), { month: 'short', year: 'numeric' })
}

export function buildSimpleCountryTooltipHtml(name: string): string {
  return `<div style="font-size:12px;font-weight:600">${escapeHtml(name)}</div>`
}

export function buildVisitedCountryTooltipHtml(
  c: AtlasCountry,
  name: string,
  dark: boolean,
  language: string,
  t: TranslationFn,
): string {
  const safeName = escapeHtml(name)
  return `
    <div style="display:flex;flex-direction:column;gap:8px;min-width:160px">
      <div style="font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:0.1em;padding-bottom:6px;border-bottom:1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}">${safeName}</div>
      <div style="display:flex;gap:14px">
        <div><span style="font-size:16px;font-weight:800">${c.tripCount}</span> <span style="font-size:10px;opacity:0.5;text-transform:uppercase;letter-spacing:0.05em">${c.tripCount === 1 ? t('atlas.tripSingular') : t('atlas.tripPlural')}</span></div>
        <div><span style="font-size:16px;font-weight:800">${c.placeCount}</span> <span style="font-size:10px;opacity:0.5;text-transform:uppercase;letter-spacing:0.05em">${c.placeCount === 1 ? t('atlas.placeVisited') : t('atlas.placesVisited')}</span></div>
      </div>
      <div style="display:flex;gap:2px;border-top:1px solid ${dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'};padding-top:8px">
        <div style="flex:1;display:flex;flex-direction:column;gap:2px">
          <span style="font-size:9px;text-transform:uppercase;letter-spacing:0.08em;opacity:0.4">${t('atlas.firstVisit')}</span>
          <span style="font-size:12px;font-weight:700">${formatAtlasDate(c.firstVisit, language)}</span>
        </div>
        <div style="flex:1;display:flex;flex-direction:column;gap:2px">
          <span style="font-size:9px;text-transform:uppercase;letter-spacing:0.08em;opacity:0.4">${t('atlas.lastVisitLabel')}</span>
          <span style="font-size:12px;font-weight:700">${formatAtlasDate(c.lastVisit, language)}</span>
        </div>
      </div>
    </div>`
}

export function buildRegionTooltipHtml(
  regionName: string,
  countryName: string,
  visited: boolean,
  count: number,
  t: TranslationFn,
): string {
  const placeLabel = count === 1 ? t('atlas.placeVisited') : t('atlas.placesVisited')
  const base = `<div style="font-weight:600;margin-bottom:3px">${escapeHtml(regionName)}</div><div style="opacity:0.5;font-size:10px">${escapeHtml(countryName)}</div>`
  return visited
    ? `${base}<div style="margin-top:5px;font-size:11px"><b>${count}</b> ${escapeHtml(placeLabel)}</div>`
    : base
}

export function buildBucketTooltipHtml(name: string, notes: string | null | undefined): string {
  const notesHtml = notes?.trim()
    ? `<div style="font-size:10px;opacity:0.7;margin-top:2px">${escapeHtml(notes.trim())}</div>`
    : ''
  return `<div style="font-size:12px;font-weight:600">${escapeHtml(name)}</div>${notesHtml}`
}

export function getAtlasTileUrl(dark: boolean, mapTileUrl?: string): string {
  const trimmed = mapTileUrl?.trim()
  if (trimmed && /^https:\/\//i.test(trimmed)) return trimmed
  return dark
    ? 'https://{s}.basemaps.cartocdn.com/dark_nolabels/{z}/{x}/{y}{r}.png'
    : 'https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png'
}

export const BUCKET_MARKER_HTML = `<div style="width:28px;height:28px;border-radius:50%;background:rgba(251,191,36,0.9);display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,0.3);border:2px solid white"><svg width="14" height="14" viewBox="0 0 24 24" fill="white" stroke="none"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg></div>`

export function atlasCountryStrokeHover(dark: boolean): string {
  return dark ? '#818cf8' : '#4f46e5'
}

export function atlasCountryStrokeMuted(dark: boolean): string {
  return dark ? '#555' : '#94a3b8'
}
