import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.invalidWaypoint': 'Each waypoint must have finite lat and lng',
  'map.routeWaypointsRequired': 'At least 2 waypoints are required',
  'map.connections': 'Kết nối',
  'map.showConnections': 'Hiển thị lộ trình đặt vé',
  'map.hideConnections': 'Ẩn lộ trình đặt chỗ',
  'poi.searchThisArea': 'Tìm kiếm khu vực này',
  'poi.cat.restaurants': 'Nhà hàng',
  'poi.cat.cafes': 'Quán cà phê',
  'poi.cat.bars': 'Quán bar & cuộc sống về đêm',
  'poi.cat.hotels': 'Chỗ ở',
  'poi.cat.sights': 'Điểm tham quan',
  'poi.cat.museums': 'Bảo tàng & văn hóa',
  'poi.cat.nature': 'Thiên nhiên & công viên',
  'poi.cat.activities': 'Các hoạt động',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': 'Hiển thị tất cả lộ trình đặt chỗ',
  'map.hideAllConnections': 'Ẩn tất cả lộ trình đặt chỗ',
};
export default map;
