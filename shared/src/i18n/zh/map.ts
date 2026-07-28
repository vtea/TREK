import type { TranslationStrings } from '../types';

const map: TranslationStrings = {
  'map.connections': '连接',
  'map.showConnections': '显示预订路线',
  'map.hideConnections': '隐藏预订路线',
  'poi.searchThisArea': '搜索此区域',
  'poi.cat.restaurants': '餐厅',
  'poi.cat.cafes': '咖啡馆',
  'poi.cat.bars': '酒吧与夜生活',
  'poi.cat.hotels': '住宿',
  'poi.cat.sights': '景点',
  'poi.cat.museums': '博物馆与文化',
  'poi.cat.nature': '自然与公园',
  'poi.cat.activities': '活动',
  'map.bboxRequired': 'A valid bbox (south, west, north, east) is required',
  'map.invalidLocationBiasLatLng': 'Invalid locationBias: lat and lng must be finite numbers',
  'map.invalidLocationBiasBounds': 'Invalid locationBias: low and high must have finite lat and lng',
  'map.routeWaypointsRequired': '至少需要 2 个路径点',
  'map.routeWaypointsMax': '路径点过多（最多 16 个）',
  'map.invalidRouteProfile': '无效的路径类型',
  'map.invalidWaypoint': '每个路径点必须包含有效的 lat 和 lng',
  'map.weatherFetchError': 'Error fetching weather data',
  'map.weatherFetchDetailedError': 'Error fetching detailed weather data',
  'map.showAllConnections': '显示所有预订路线',
  'map.hideAllConnections': '隐藏所有预订路线',
};
export default map;
