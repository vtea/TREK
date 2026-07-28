import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Соединения',
  'map.showConnections': 'Показать маршруты бронирований',
  'map.hideConnections': 'Скрыть маршруты бронирований',
  'poi.searchThisArea': 'Искать в этой области',
  'poi.cat.restaurants': 'Рестораны',
  'poi.cat.cafes': 'Кафе',
  'poi.cat.bars': 'Бары и ночная жизнь',
  'poi.cat.hotels': 'Жильё',
  'poi.cat.sights': 'Достопримечательности',
  'poi.cat.museums': 'Музеи и культура',
  'poi.cat.nature': 'Природа и парки',
  'poi.cat.activities': 'Развлечения',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Показать все маршруты бронирований',
  'map.hideAllConnections': 'Скрыть все маршруты бронирований',
};
export default map;
