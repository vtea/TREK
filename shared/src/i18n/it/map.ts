import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Connessioni',
  'map.showConnections': 'Mostra percorsi prenotati',
  'map.hideConnections': 'Nascondi percorsi prenotati',
  'poi.searchThisArea': 'Cerca in questa zona',
  'poi.cat.restaurants': 'Ristoranti',
  'poi.cat.cafes': 'Caffè',
  'poi.cat.bars': 'Bar e vita notturna',
  'poi.cat.hotels': 'Alloggi',
  'poi.cat.sights': 'Attrazioni',
  'poi.cat.museums': 'Musei e cultura',
  'poi.cat.nature': 'Natura e parchi',
  'poi.cat.activities': 'Attività',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Mostra tutti i percorsi prenotati',
  'map.hideAllConnections': 'Nascondi tutti i percorsi prenotati',
};
export default map;
