import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': '연결',
  'map.showConnections': '예약 경로 표시',
  'map.hideConnections': '예약 경로 숨기기',
  'poi.searchThisArea': '이 지역 검색',
  'poi.cat.restaurants': '음식점',
  'poi.cat.cafes': '카페',
  'poi.cat.bars': '바 & 나이트라이프',
  'poi.cat.hotels': '숙소',
  'poi.cat.sights': '명소',
  'poi.cat.museums': '박물관 & 문화',
  'poi.cat.nature': '자연 & 공원',
  'poi.cat.activities': '액티비티',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': '모든 예약 경로 표시',
  'map.hideAllConnections': '모든 예약 경로 숨기기',
};
export default map;
