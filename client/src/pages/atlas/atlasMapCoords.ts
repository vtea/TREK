import { wgs84ToGcj02 } from '@trek/shared'

export function transformCoords(coords: unknown, transform: (lng: number, lat: number) => [number, number]): unknown {
  if (!Array.isArray(coords)) return coords
  if (typeof coords[0] === 'number') {
    const [lng, lat] = transform(coords[0] as number, coords[1] as number)
    return [lng, lat]
  }
  return coords.map(c => transformCoords(c, transform))
}

export function toGcjGeoJson(geo: GeoJSON.FeatureCollection): GeoJSON.FeatureCollection {
  const toGcj = (lng: number, lat: number): [number, number] => {
    const gcj = wgs84ToGcj02(lat, lng)
    return [gcj.lng, gcj.lat]
  }
  return {
    type: 'FeatureCollection',
    features: geo.features.map(f => {
      if (!f.geometry || f.geometry.type === 'GeometryCollection') return f
      return {
        ...f,
        geometry: {
          ...f.geometry,
          coordinates: transformCoords((f.geometry as GeoJSON.Geometry & { coordinates: unknown }).coordinates, toGcj),
        } as GeoJSON.Geometry,
      }
    }),
  }
}
