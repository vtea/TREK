import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': '接続',
  'map.showConnections': '予約ルートを表示',
  'map.hideConnections': '予約ルートを非表示',
  'poi.searchThisArea': 'このエリアを検索',
  'poi.cat.restaurants': 'レストラン',
  'poi.cat.cafes': 'カフェ',
  'poi.cat.bars': 'バー・ナイトライフ',
  'poi.cat.hotels': '宿泊施設',
  'poi.cat.sights': '観光スポット',
  'poi.cat.museums': '美術館・文化施設',
  'poi.cat.nature': '自然・公園',
  'poi.cat.activities': 'アクティビティ',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'すべての予約ルートを表示',
  'map.hideAllConnections': 'すべての予約ルートを非表示',
};
export default map;
