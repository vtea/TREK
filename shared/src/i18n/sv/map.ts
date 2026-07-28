import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Anslutningar',
  'map.showConnections': 'Visa bokningsvägar',
  'map.hideConnections': 'Dölj bokningsvägar',
  'poi.searchThisArea': 'Sök i detta område',
  'poi.cat.restaurants': 'Restauranger',
  'poi.cat.cafes': 'Kaféer',
  'poi.cat.bars': 'Barer och nattliv',
  'poi.cat.hotels': 'Boende',
  'poi.cat.sights': 'Sevärdheter',
  'poi.cat.museums': 'Museer och kultur',
  'poi.cat.nature': 'Natur och parker',
  'poi.cat.activities': 'Aktiviteter',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Visa alla bokningsvägar',
  'map.hideAllConnections': 'Dölj alla bokningsvägar',
};
export default map;
