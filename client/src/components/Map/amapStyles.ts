export type AmapStyleId =
  | 'normal'
  | 'satellite'
  | 'satellite_road'
  | 'dark'
  | 'light'
  | 'whitesmoke'

export interface AmapStylePreset {
  id: AmapStyleId
  nameKey: string
  tags?: string[]
}

export const AMAP_STYLE_PRESETS: AmapStylePreset[] = [
  { id: 'normal', nameKey: 'settings.amapStyleNormal', tags: ['2D'] },
  { id: 'satellite', nameKey: 'settings.amapStyleSatellite', tags: ['Satellite'] },
  { id: 'satellite_road', nameKey: 'settings.amapStyleSatelliteRoad', tags: ['Satellite', 'Hybrid'] },
  { id: 'dark', nameKey: 'settings.amapStyleDark', tags: ['Dark'] },
  { id: 'light', nameKey: 'settings.amapStyleLight', tags: ['Minimal'] },
  { id: 'whitesmoke', nameKey: 'settings.amapStyleWhitesmoke' },
]

/** Valid style IDs — keep in sync with server VALID_VALUES.amap_style */
export const AMAP_STYLE_IDS = AMAP_STYLE_PRESETS.map(p => p.id)

const VALID_IDS = new Set<string>(AMAP_STYLE_IDS)

const VECTOR_THEME: Partial<Record<AmapStyleId, string>> = {
  normal: 'amap://styles/normal',
  dark: 'amap://styles/dark',
  light: 'amap://styles/light',
  whitesmoke: 'amap://styles/whitesmoke',
}

export function normalizeAmapStyle(id: unknown): AmapStyleId {
  return typeof id === 'string' && VALID_IDS.has(id) ? id as AmapStyleId : 'normal'
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyAmapStyle(map: any, AMap: any, styleId: unknown): void {
  const id = normalizeAmapStyle(styleId)
  try {
    if (id === 'satellite') {
      map.setLayers([new AMap.TileLayer.Satellite()])
      return
    }
    if (id === 'satellite_road') {
      map.setLayers([new AMap.TileLayer.Satellite(), new AMap.TileLayer.RoadNet()])
      return
    }
    map.setLayers([new AMap.TileLayer()])
    map.setMapStyle(VECTOR_THEME[id] || VECTOR_THEME.normal)
  } catch (err) {
    console.warn('[applyAmapStyle]', id, err)
  }
}
