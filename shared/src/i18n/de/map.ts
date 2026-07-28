import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Verbindungen',
  'map.showConnections': 'Buchungsrouten anzeigen',
  'map.hideConnections': 'Buchungsrouten ausblenden',
  'poi.searchThisArea': 'Diesen Bereich durchsuchen',
  'poi.cat.restaurants': 'Restaurants',
  'poi.cat.cafes': 'Cafés',
  'poi.cat.bars': 'Bars & Nachtleben',
  'poi.cat.hotels': 'Unterkünfte',
  'poi.cat.sights': 'Sehenswürdigkeiten',
  'poi.cat.museums': 'Museen & Kultur',
  'poi.cat.nature': 'Natur & Parks',
  'poi.cat.activities': 'Aktivitäten',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Alle Buchungsrouten anzeigen',
  'map.hideAllConnections': 'Alle Buchungsrouten ausblenden',
};
export default map;
