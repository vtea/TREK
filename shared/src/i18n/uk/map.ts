import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Сполучення',
  'map.showConnections': 'Показати маршрути бронювань',
  'map.hideConnections': 'Приховати маршрути бронювань',
  'poi.searchThisArea': 'Шукати в цій області',
  'poi.cat.restaurants': 'Ресторани',
  'poi.cat.cafes': 'Кафе',
  'poi.cat.bars': 'Бари та нічне життя',
  'poi.cat.hotels': 'Житло',
  'poi.cat.sights': 'Визначні місця',
  'poi.cat.museums': 'Музеї та культура',
  'poi.cat.nature': 'Природа та парки',
  'poi.cat.activities': 'Активності',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Показати всі маршрути бронювань',
  'map.hideAllConnections': 'Приховати всі маршрути бронювань',
};
export default map;
