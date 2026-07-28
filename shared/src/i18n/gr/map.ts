import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Συνδέσεις',
  'map.showConnections': 'Εμφάνιση διαδρομών κρατήσεων',
  'map.hideConnections': 'Απόκρυψη διαδρομών κρατήσεων',
  'poi.searchThisArea': 'Αναζήτηση σε αυτήν την περιοχή',
  'poi.cat.restaurants': 'Εστιατόρια',
  'poi.cat.cafes': 'Καφέ',
  'poi.cat.bars': 'Μπαρ & νυχτερινή ζωή',
  'poi.cat.hotels': 'Διαμονή',
  'poi.cat.sights': 'Αξιοθέατα',
  'poi.cat.museums': 'Μουσεία & πολιτισμός',
  'poi.cat.nature': 'Φύση & πάρκα',
  'poi.cat.activities': 'Δραστηριότητες',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Εμφάνιση όλων των διαδρομών κρατήσεων',
  'map.hideAllConnections': 'Απόκρυψη όλων των διαδρομών κρατήσεων',
};
export default map;
