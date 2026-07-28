import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.connections': 'Connections',
  'map.showConnections': 'Show booking routes',
  'map.hideConnections': 'Hide booking routes',
  'poi.searchThisArea': 'Search this area',
  'poi.cat.restaurants': 'Restaurants',
  'poi.cat.cafes': 'Cafés',
  'poi.cat.bars': 'Bars & nightlife',
  'poi.cat.hotels': 'Accommodation',
  'poi.cat.sights': 'Sights',
  'poi.cat.museums': 'Museums & culture',
  'poi.cat.nature': 'Nature & parks',
  'poi.cat.activities': 'Activities',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.routeWaypointsMax': 'Too many waypoints (maximum 16)',
  'map.invalidRouteProfile': 'Invalid route profile',
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Show all booking routes',
  'map.hideAllConnections': 'Hide all booking routes',
};
export default map;
