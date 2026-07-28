import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Spojení',
  'map.showConnections': 'Zobrazit trasy rezervací',
  'map.hideConnections': 'Skrýt trasy rezervací',
  'poi.searchThisArea': 'Hledat v této oblasti',
  'poi.cat.restaurants': 'Restaurace',
  'poi.cat.cafes': 'Kavárny',
  'poi.cat.bars': 'Bary a noční život',
  'poi.cat.hotels': 'Ubytování',
  'poi.cat.sights': 'Památky',
  'poi.cat.museums': 'Muzea a kultura',
  'poi.cat.nature': 'Příroda a parky',
  'poi.cat.activities': 'Aktivity',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Zobrazit všechny trasy rezervací',
  'map.hideAllConnections': 'Skrýt všechny trasy rezervací',
};
export default map;
