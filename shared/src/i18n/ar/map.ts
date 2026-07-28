import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'الاتصالات',
  'map.showConnections': 'عرض مسارات الحجوزات',
  'map.hideConnections': 'إخفاء مسارات الحجوزات',
  'poi.searchThisArea': 'البحث في هذه المنطقة',
  'poi.cat.restaurants': 'مطاعم',
  'poi.cat.cafes': 'مقاهٍ',
  'poi.cat.bars': 'حانات وحياة ليلية',
  'poi.cat.hotels': 'أماكن إقامة',
  'poi.cat.sights': 'معالم',
  'poi.cat.museums': 'متاحف وثقافة',
  'poi.cat.nature': 'طبيعة وحدائق',
  'poi.cat.activities': 'أنشطة',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'إظهار جميع مسارات الحجوزات',
  'map.hideAllConnections': 'إخفاء جميع مسارات الحجوزات',
};
export default map;
