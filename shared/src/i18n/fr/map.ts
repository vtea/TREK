import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Connexions',
  'map.showConnections': 'Afficher les itinéraires',
  'map.hideConnections': 'Masquer les itinéraires',
  'poi.searchThisArea': 'Rechercher dans cette zone',
  'poi.cat.restaurants': 'Restaurants',
  'poi.cat.cafes': 'Cafés',
  'poi.cat.bars': 'Bars & vie nocturne',
  'poi.cat.hotels': 'Hébergement',
  'poi.cat.sights': 'Sites touristiques',
  'poi.cat.museums': 'Musées & culture',
  'poi.cat.nature': 'Nature & parcs',
  'poi.cat.activities': 'Activités',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Afficher tous les itinéraires',
  'map.hideAllConnections': 'Masquer tous les itinéraires',
};
export default map;
