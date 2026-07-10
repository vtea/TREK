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

/**
 * Gaode official hybrid overlay tiles (影像路网，含路网 + 城市/POI 注记).
 *
 * `TileLayer.RoadNet` is roads-only — it does NOT include city/hotel POI text.
 * The published tile service for “卫星 + 路网 + 注记” is style=8 with scl=1:
 *   https://wprd0{1-4}.is.autonavi.com/appmaptile?...&style=8&scl=1
 *
 * Do not enable detectRetina here: it mis-scales these 256px bitmaps and makes
 * Chinese glyphs unreadable on HiDPI screens.
 */
function labeledRoadNetTileUrl(x: number, y: number, z: number): string {
  const s = (Math.abs(x + y) % 4) + 1
  return `https://wprd0${s}.is.autonavi.com/appmaptile?x=${x}&y=${y}&z=${z}&lang=zh_cn&size=1&scl=1&style=8`
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function createLabeledRoadNetLayer(AMap: any): unknown {
  return new AMap.TileLayer({
    zIndex: 4,
    tileSize: 256,
    getTileUrl: labeledRoadNetTileUrl,
  })
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyAmapStyle(map: any, AMap: any, styleId: unknown): void {
  const id = normalizeAmapStyle(styleId)
  try {
    map.setFeatures?.(['bg', 'road', 'building', 'point'])

    if (id === 'satellite') {
      // Imagery only (no road/POI overlay), matching Gaode's satellite layer demo.
      map.setLayers([new AMap.TileLayer.Satellite()])
      return
    }
    if (id === 'satellite_road') {
      // Official Satellite + official 注记路网 tiles (style=8), not TileLayer.RoadNet.
      map.setLayers([
        new AMap.TileLayer.Satellite(),
        createLabeledRoadNetLayer(AMap),
      ])
      return
    }
    map.setLayers([new AMap.TileLayer()])
    map.setMapStyle(VECTOR_THEME[id] || VECTOR_THEME.normal)
  } catch (err) {
    console.warn('[applyAmapStyle]', id, err)
  }
}
