import type { AtlasSearchResult } from './atlasMapTypes'

type CountryOption = { code: string; label: string }
type RemotePlace = { name?: string; address?: string; lat?: number | null; lng?: number | null }

/** Merge local country matches with remote geocoding results (max 4 + 4 = 8). */
export function mergeAtlasSearchResults(
  query: string,
  countryOptions: CountryOption[],
  remotePlaces: RemotePlace[],
): AtlasSearchResult[] {
  const q = query.trim().toLowerCase()
  if (!q) return []

  const countryLabels = new Set<string>()
  const countries: AtlasSearchResult[] = []
  for (const o of countryOptions) {
    if (o.label.toLowerCase().includes(q) || o.code.toLowerCase() === q) {
      countries.push({ kind: 'country', code: o.code, label: o.label })
      countryLabels.add(o.label.toLowerCase())
      if (countries.length >= 4) break
    }
  }

  const cities: AtlasSearchResult[] = []
  for (const p of remotePlaces) {
    const lat = Number(p.lat)
    const lng = Number(p.lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
    const name = String(p.name || p.address?.split(',')[0] || '').trim()
    if (!name) continue
    if (countryLabels.has(name.toLowerCase())) continue
    cities.push({ kind: 'city', name, address: p.address, lat, lng })
    if (cities.length >= 4) break
  }

  return [...countries, ...cities].slice(0, 8)
}

export function atlasSearchResultKey(r: AtlasSearchResult): string {
  return r.kind === 'country' ? `country:${r.code}` : `city:${r.lat},${r.lng},${r.name}`
}
