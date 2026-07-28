import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Kapcsolatok',
  'map.showConnections': 'Foglalási útvonalak megjelenítése',
  'map.hideConnections': 'Foglalási útvonalak elrejtése',
  'poi.searchThisArea': 'Keresés ezen a területen',
  'poi.cat.restaurants': 'Éttermek',
  'poi.cat.cafes': 'Kávézók',
  'poi.cat.bars': 'Bárok és éjszakai élet',
  'poi.cat.hotels': 'Szállás',
  'poi.cat.sights': 'Látnivalók',
  'poi.cat.museums': 'Múzeumok és kultúra',
  'poi.cat.nature': 'Természet és parkok',
  'poi.cat.activities': 'Programok',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Összes foglalási útvonal megjelenítése',
  'map.hideAllConnections': 'Összes foglalási útvonal elrejtése',
};
export default map;
