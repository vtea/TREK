import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Bağlantılar',
  'map.showConnections': 'Rezervasyon rotalarını göster',
  'map.hideConnections': 'Rezervasyon rotalarını gizle',
  'poi.searchThisArea': 'Bu alanda ara',
  'poi.cat.restaurants': 'Restoranlar',
  'poi.cat.cafes': 'Kafeler',
  'poi.cat.bars': 'Bar ve gece hayatı',
  'poi.cat.hotels': 'Konaklama',
  'poi.cat.sights': 'Gezilecek yerler',
  'poi.cat.museums': 'Müzeler ve kültür',
  'poi.cat.nature': 'Doğa ve parklar',
  'poi.cat.activities': 'Aktiviteler',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Tüm rezervasyon rotalarını göster',
  'map.hideAllConnections': 'Tüm rezervasyon rotalarını gizle',
};
export default map;
