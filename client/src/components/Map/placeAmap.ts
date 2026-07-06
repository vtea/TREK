/** Build an Amap navigation URL for external opening. */
export function generateAmapUrl(places: { lat: number; lng: number; name?: string }[]): string | null {
  const valid = places.filter(p => p.lat && p.lng)
  if (valid.length === 0) return null
  if (valid.length === 1) {
    return `https://uri.amap.com/marker?position=${valid[0].lng},${valid[0].lat}&name=${encodeURIComponent(valid[0].name || '')}`
  }
  const from = valid[0]
  const to = valid[valid.length - 1]
  return `https://uri.amap.com/navigation?from=${from.lng},${from.lat}&to=${to.lng},${to.lat}&mode=car`
}
