import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Verbindingen',
  'map.showConnections': 'Boekingsroutes tonen',
  'map.hideConnections': 'Boekingsroutes verbergen',
  'poi.searchThisArea': 'Dit gebied doorzoeken',
  'poi.cat.restaurants': 'Restaurants',
  'poi.cat.cafes': 'Cafés',
  'poi.cat.bars': 'Bars & uitgaan',
  'poi.cat.hotels': 'Accommodatie',
  'poi.cat.sights': 'Bezienswaardigheden',
  'poi.cat.museums': 'Musea & cultuur',
  'poi.cat.nature': 'Natuur & parken',
  'poi.cat.activities': 'Activiteiten',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Alle boekingsroutes tonen',
  'map.hideAllConnections': 'Alle boekingsroutes verbergen',
};
export default map;
