import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Koneksi',
  'map.showConnections': 'Tampilkan rute pemesanan',
  'map.hideConnections': 'Sembunyikan rute pemesanan',
  'poi.searchThisArea': 'Cari di area ini',
  'poi.cat.restaurants': 'Restoran',
  'poi.cat.cafes': 'Kafe',
  'poi.cat.bars': 'Bar & hiburan malam',
  'poi.cat.hotels': 'Penginapan',
  'poi.cat.sights': 'Tempat wisata',
  'poi.cat.museums': 'Museum & budaya',
  'poi.cat.nature': 'Alam & taman',
  'poi.cat.activities': 'Aktivitas',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Tampilkan semua rute pemesanan',
  'map.hideAllConnections': 'Sembunyikan semua rute pemesanan',
};
export default map;
