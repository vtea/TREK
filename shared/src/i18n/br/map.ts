import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Conexões',
  'map.showConnections': 'Mostrar rotas de reservas',
  'map.hideConnections': 'Ocultar rotas de reservas',
  'poi.searchThisArea': 'Pesquisar nesta área',
  'poi.cat.restaurants': 'Restaurantes',
  'poi.cat.cafes': 'Cafés',
  'poi.cat.bars': 'Bares e vida noturna',
  'poi.cat.hotels': 'Hospedagem',
  'poi.cat.sights': 'Pontos turísticos',
  'poi.cat.museums': 'Museus e cultura',
  'poi.cat.nature': 'Natureza e parques',
  'poi.cat.activities': 'Atividades',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Mostrar todas as rotas de reservas',
  'map.hideAllConnections': 'Ocultar todas as rotas de reservas',
};
export default map;
