import {
  formatAmapLocation,
  gcj02ToWgs84,
  parseAmapLocation,
  wgs84ToGcj02,
} from '@trek/shared';

const AMAP_BASE = 'https://restapi.amap.com';

let amapApiCallCount = 0;

function amapFetch(path: string, params: Record<string, string>, label: string): Promise<Response> {
  amapApiCallCount++;
  const qs = new URLSearchParams({ ...params, key: params.key });
  const url = `${AMAP_BASE}${path}?${qs}`;
  console.debug(`[Amap API] #${amapApiCallCount} ${label} → ${path}`);
  return fetch(url, { signal: AbortSignal.timeout(15000) });
}

interface AmapPoi {
  id?: string;
  name?: string;
  address?: string;
  location?: string;
  type?: string;
  tel?: string;
  website?: string;
  business_area?: string;
  cityname?: string;
  adname?: string;
  photos?: { title?: string; url?: string }[];
}

interface AmapTip {
  id?: string;
  name?: string;
  district?: string;
  address?: string;
  location?: string;
}

function mapPoiToPlace(poi: AmapPoi): Record<string, unknown> {
  const coords = poi.location ? parseAmapLocation(poi.location) : null;
  const address = poi.address || [poi.cityname, poi.adname, poi.business_area].filter(Boolean).join(', ') || '';
  return {
    amap_poi_id: poi.id || null,
    google_place_id: null,
    google_ftid: null,
    osm_id: poi.id ? `amap:${poi.id}` : null,
    name: poi.name || '',
    address,
    lat: coords?.lat ?? null,
    lng: coords?.lng ?? null,
    rating: null,
    website: poi.website || null,
    phone: poi.tel || null,
    types: poi.type ? poi.type.split(';') : [],
    source: 'amap',
  };
}

function stripAmapPrefix(placeId: string): string {
  return placeId.startsWith('amap:') ? placeId.slice(5) : placeId;
}

/** Keyword search via Amap place/text. */
export async function amapSearchPlaces(
  apiKey: string,
  query: string,
  locationBias?: { lat: number; lng: number; radius?: number },
): Promise<{ places: Record<string, unknown>[]; source: string }> {
  const params: Record<string, string> = {
    key: apiKey,
    keywords: query,
    offset: '10',
    page: '1',
    extensions: 'all',
  };
  if (locationBias) {
    params.location = formatAmapLocation(locationBias.lat, locationBias.lng);
    params.radius = String(locationBias.radius ?? 50000);
  }
  const res = await amapFetch('/v3/place/text', params, 'place/text');
  const data = await res.json() as { status: string; pois?: AmapPoi[]; info?: string };
  if (data.status !== '1') {
    throw Object.assign(new Error(data.info || 'Amap search error'), { status: 502 });
  }
  // Drop POIs without a parseable location — clients must not invent markers
  // from name/address-only results (leads to "没有坐标的地点" after add).
  const places = (data.pois || [])
    .map(mapPoiToPlace)
    .filter((p) => p.lat != null && p.lng != null);
  return { places, source: 'amap' };
}

/** Input tips (autocomplete). */
export async function amapAutocomplete(
  apiKey: string,
  input: string,
  locationBias?: { low: { lat: number; lng: number }; high: { lat: number; lng: number } },
): Promise<{ suggestions: { placeId: string; mainText: string; secondaryText: string }[]; source: string }> {
  const params: Record<string, string> = { key: apiKey, keywords: input, datatype: 'all' };
  if (locationBias) {
    const centerLat = (locationBias.low.lat + locationBias.high.lat) / 2;
    const centerLng = (locationBias.low.lng + locationBias.high.lng) / 2;
    params.location = formatAmapLocation(centerLat, centerLng);
  }
  const res = await amapFetch('/v3/assistant/inputtips', params, 'inputtips');
  const data = await res.json() as { status: string; tips?: AmapTip[]; info?: string };
  if (data.status !== '1') {
    throw Object.assign(new Error(data.info || 'Amap autocomplete error'), { status: 502 });
  }
  const suggestions = (data.tips || [])
    .filter(t => t.id && t.name && t.location)
    .slice(0, 5)
    .map(t => ({
      placeId: `amap:${t.id}`,
      mainText: t.name || '',
      secondaryText: [t.district, t.address].filter(Boolean).join(', '),
    }));
  return { suggestions, source: 'amap' };
}

/** Reverse geocode (WGS input → WGS output). */
export async function amapReverseGeocode(
  apiKey: string,
  lat: string,
  lng: string,
): Promise<{ name: string | null; address: string | null }> {
  const wgsLat = parseFloat(lat);
  const wgsLng = parseFloat(lng);
  if (!Number.isFinite(wgsLat) || !Number.isFinite(wgsLng)) {
    return { name: null, address: null };
  }
  const params: Record<string, string> = {
    key: apiKey,
    location: formatAmapLocation(wgsLat, wgsLng),
    extensions: 'all',
  };
  const res = await amapFetch('/v3/geocode/regeo', params, 'regeo');
  const data = await res.json() as {
    status: string;
    regeocode?: {
      formatted_address?: string;
      addressComponent?: { building?: string; neighborhood?: { name?: string }; township?: string };
      pois?: { name?: string }[];
    };
  };
  if (data.status !== '1' || !data.regeocode) return { name: null, address: null };
  const rg = data.regeocode;
  const name = rg.pois?.[0]?.name
    || rg.addressComponent?.building
    || rg.addressComponent?.neighborhood?.name
    || rg.addressComponent?.township
    || null;
  return { name, address: rg.formatted_address || null };
}

/** POI detail by amap id. */
export async function amapPlaceDetails(
  apiKey: string,
  placeId: string,
): Promise<{ place: Record<string, unknown> }> {
  const id = stripAmapPrefix(placeId);
  const params: Record<string, string> = { key: apiKey, id, extensions: 'all' };
  const res = await amapFetch('/v3/place/detail', params, 'place/detail');
  const data = await res.json() as { status: string; pois?: AmapPoi[]; info?: string };
  if (data.status !== '1' || !data.pois?.[0]) {
    throw Object.assign(new Error(data.info || 'Amap place not found'), { status: 404 });
  }
  const poi = data.pois[0];
  const base = mapPoiToPlace(poi);
  return {
    place: {
      ...base,
      amap_poi_id: id,
      osm_id: `amap:${id}`,
      source: 'amap',
    },
  };
}

/** First POI photo URL from place/detail (extensions=all), or null if none. */
export async function amapPlacePhotoUrl(apiKey: string, placeId: string): Promise<string | null> {
  const id = stripAmapPrefix(placeId);
  const params: Record<string, string> = { key: apiKey, id, extensions: 'all' };
  try {
    const res = await amapFetch('/v3/place/detail', params, 'place/detail/photo');
    const data = await res.json() as { status: string; pois?: AmapPoi[] };
    if (data.status !== '1' || !data.pois?.[0]?.photos?.length) return null;
    const url = data.pois[0].photos.find(p => p.url)?.url;
    return url || null;
  } catch {
    return null;
  }
}

/** Map TREK POI pill categories to Amap type codes. */
const CATEGORY_AMAP_TYPES: Record<string, string> = {
  restaurant: '050000',
  cafe: '050000',
  bar: '080000',
  hotel: '100000',
  sights: '110000',
  museum: '140000',
  nature: '110000',
  activity: '080000',
  shopping: '060000',
  supermarket: '060000',
  pharmacy: '090000',
  atm: '160300',
  fuel: '010000',
  parking: '150900',
  hospital: '090000',
};

/** Nearby POI search within bbox (replaces Overpass when geo_provider=amap). */
export async function amapSearchPois(
  apiKey: string,
  category: string,
  bbox: { south: number; west: number; north: number; east: number },
): Promise<{ pois: Record<string, unknown>[]; source: string }> {
  const types = CATEGORY_AMAP_TYPES[category];
  if (!types) return { pois: [], source: 'amap' };

  const centerLat = (bbox.south + bbox.north) / 2;
  const centerLng = (bbox.west + bbox.east) / 2;
  // Approximate radius from bbox diagonal (meters, capped at 50 km)
  const latKm = (bbox.north - bbox.south) * 111;
  const lngKm = (bbox.east - bbox.west) * 111 * Math.cos((centerLat * Math.PI) / 180);
  const radius = Math.min(50000, Math.max(500, Math.sqrt(latKm * latKm + lngKm * lngKm) * 500));

  const params: Record<string, string> = {
    key: apiKey,
    location: formatAmapLocation(centerLat, centerLng),
    radius: String(Math.round(radius)),
    types,
    offset: '25',
    page: '1',
    extensions: 'all',
  };
  const res = await amapFetch('/v3/place/around', params, 'place/around');
  const data = await res.json() as { status: string; pois?: AmapPoi[] };
  if (data.status !== '1') return { pois: [], source: 'amap' };

  const pois = (data.pois || [])
    .filter(p => p.location && p.id)
    .map(p => {
      const coords = parseAmapLocation(p.location!);
      if (!coords) return null;
      // Filter to viewport
      if (coords.lat < bbox.south || coords.lat > bbox.north
        || coords.lng < bbox.west || coords.lng > bbox.east) return null;
      return {
        osm_id: `amap:${p.id}`,
        name: p.name || '',
        lat: coords.lat,
        lng: coords.lng,
        category,
        poi_type: p.type || category,
        address: p.address || null,
        website: p.website || null,
        phone: p.tel || null,
        opening_hours: null,
        cuisine: null,
        source: 'amap',
      };
    })
    .filter(Boolean);

  return { pois, source: 'amap' };
}

/** Decode Amap polyline (direction API format). */
function decodeAmapPolyline(encoded: string): [number, number][] {
  const coords: [number, number][] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let b: number;
    let shift = 0;
    let result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlat = (result & 1) ? ~(result >> 1) : (result >> 1);
    lat += dlat;
    shift = 0;
    result = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dlng = (result & 1) ? ~(result >> 1) : (result >> 1);
    lng += dlng;
    const gcjLat = lat / 1e6;
    const gcjLng = lng / 1e6;
    const wgs = gcj02ToWgs84(gcjLat, gcjLng);
    coords.push([wgs.lat, wgs.lng]);
  }
  return coords;
}

const ROUTE_PROFILE_PATH: Record<'driving' | 'walking' | 'cycling', string> = {
  driving: '/v3/direction/driving',
  walking: '/v3/direction/walking',
  cycling: '/v3/direction/bicycling',
};

/** Route planning via Amap direction API. Input/output WGS-84. */
export async function amapCalculateRoute(
  apiKey: string,
  waypoints: { lat: number; lng: number }[],
  profile: 'driving' | 'walking' | 'cycling' = 'driving',
): Promise<{ coordinates: [number, number][]; distance: number; duration: number; source: string }> {
  if (waypoints.length < 2) {
    throw Object.assign(new Error('At least 2 waypoints required'), { status: 400 });
  }

  const toLoc = (wp: { lat: number; lng: number }) => formatAmapLocation(wp.lat, wp.lng);
  const origin = toLoc(waypoints[0]);
  const destination = toLoc(waypoints[waypoints.length - 1]);
  const middle = waypoints.slice(1, -1);
  const params: Record<string, string> = {
    key: apiKey,
    origin,
    destination,
    extensions: 'base',
  };
  if (middle.length > 0) {
    params.waypoints = middle.map(toLoc).join(';');
  }

  const res = await amapFetch(ROUTE_PROFILE_PATH[profile], params, `direction/${profile}`);
  const data = await res.json() as {
    status: string;
    info?: string;
    route?: {
      paths?: { distance?: string; duration?: string; steps?: { polyline?: string }[] }[];
    };
  };
  if (data.status !== '1' || !data.route?.paths?.[0]) {
    throw Object.assign(new Error(data.info || 'No route found'), { status: 404 });
  }

  const path = data.route.paths[0];
  const coordinates: [number, number][] = [];
  for (const step of path.steps || []) {
    if (!step.polyline) continue;
    // Amap returns semicolon-separated lng,lat pairs in steps
    const pairs = step.polyline.split(';');
    for (const pair of pairs) {
      const parts = pair.split(',');
      if (parts.length !== 2) continue;
      const gcjLng = parseFloat(parts[0]);
      const gcjLat = parseFloat(parts[1]);
      if (!Number.isFinite(gcjLat) || !Number.isFinite(gcjLng)) continue;
      const wgs = gcj02ToWgs84(gcjLat, gcjLng);
      coordinates.push([wgs.lat, wgs.lng]);
    }
  }

  return {
    coordinates,
    distance: parseFloat(path.distance || '0') || 0,
    duration: parseFloat(path.duration || '0') || 0,
    source: 'amap',
  };
}

/** Resolve Amap share URLs to WGS coordinates. */
export async function amapResolveUrl(
  apiKey: string,
  url: string,
): Promise<{ lat: number; lng: number; name: string | null; address: string | null }> {
  // amap.com, uri.amap.com, ditu.amap.com share links
  const coordMatch = url.match(/(?:position|marker|location)=(-?\d+\.?\d*)[,%2C](-?\d+\.?\d*)/i)
    || url.match(/(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (coordMatch) {
    // Amap share URLs use position/location/marker as lng,lat (GCJ-02).
    const gcjLng = parseFloat(coordMatch[1]);
    const gcjLat = parseFloat(coordMatch[2]);
    if (Number.isFinite(gcjLat) && Number.isFinite(gcjLng)) {
      const wgs = gcj02ToWgs84(gcjLat, gcjLng);
      const rev = await amapReverseGeocode(apiKey, String(wgs.lat), String(wgs.lng));
      return { lat: wgs.lat, lng: wgs.lng, name: rev.name, address: rev.address };
    }
  }

  // POI id in URL: poiid=B0FF...
  const poiMatch = url.match(/(?:poiid|id)=([A-Z0-9]+)/i);
  if (poiMatch) {
    const { place } = await amapPlaceDetails(apiKey, `amap:${poiMatch[1]}`);
    return {
      lat: (place.lat as number) ?? 0,
      lng: (place.lng as number) ?? 0,
      name: (place.name as string) || null,
      address: (place.address as string) || null,
    };
  }

  throw Object.assign(new Error('Could not extract coordinates from URL'), { status: 400 });
}

export { wgs84ToGcj02, gcj02ToWgs84 };
