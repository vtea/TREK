import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Połączenia',
  'map.showConnections': 'Pokaż trasy rezerwacji',
  'map.hideConnections': 'Ukryj trasy rezerwacji',
  'poi.searchThisArea': 'Szukaj w tym obszarze',
  'poi.cat.restaurants': 'Restauracje',
  'poi.cat.cafes': 'Kawiarnie',
  'poi.cat.bars': 'Bary i życie nocne',
  'poi.cat.hotels': 'Noclegi',
  'poi.cat.sights': 'Atrakcje',
  'poi.cat.museums': 'Muzea i kultura',
  'poi.cat.nature': 'Przyroda i parki',
  'poi.cat.activities': 'Aktywności',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Pokaż wszystkie trasy rezerwacji',
  'map.hideAllConnections': 'Ukryj wszystkie trasy rezerwacji',
};
export default map;
