import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Conexiones',
  'map.showConnections': 'Mostrar rutas de reservas',
  'map.hideConnections': 'Ocultar rutas de reservas',
  'poi.searchThisArea': 'Buscar en esta zona',
  'poi.cat.restaurants': 'Restaurantes',
  'poi.cat.cafes': 'Cafés',
  'poi.cat.bars': 'Bares y ocio nocturno',
  'poi.cat.hotels': 'Alojamiento',
  'poi.cat.sights': 'Lugares de interés',
  'poi.cat.museums': 'Museos y cultura',
  'poi.cat.nature': 'Naturaleza y parques',
  'poi.cat.activities': 'Actividades',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Mostrar todas las rutas de reservas',
  'map.hideAllConnections': 'Ocultar todas las rutas de reservas',
};
export default map;
