/**
 * Backfill missing lat/lng on places by geocoding name+address via the user's
 * configured maps provider (Amap / Google / Nominatim).
 *
 * Usage (from repo root):
 *   cd server && node --import tsx scripts/backfill-missing-place-coords.ts
 *
 * Optional: BACKFILL_TRIP_ID=2 to limit to one trip.
 */
import { db } from '../src/db/database';
import { searchPlaces } from '../src/services/mapsService';
import { pickBestGeocodeHit, hasValidCoords } from '@trek/shared';

type PlaceRow = {
  id: number;
  trip_id: number;
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  osm_id: string | null;
  google_place_id: string | null;
  google_ftid: string | null;
};

async function main() {
  const tripFilter = process.env.BACKFILL_TRIP_ID
    ? Number(process.env.BACKFILL_TRIP_ID)
    : null;

  const places = (
    tripFilter
      ? db.prepare(`
          SELECT id, trip_id, name, address, lat, lng, osm_id, google_place_id, google_ftid
          FROM places WHERE trip_id = ? AND (lat IS NULL OR lng IS NULL)
          ORDER BY id
        `).all(tripFilter)
      : db.prepare(`
          SELECT id, trip_id, name, address, lat, lng, osm_id, google_place_id, google_ftid
          FROM places WHERE lat IS NULL OR lng IS NULL
          ORDER BY id
        `).all()
  ) as PlaceRow[];

  console.log(`Found ${places.length} places without coordinates`);
  if (!places.length) return;

  // Resolve owner user_id per trip for maps credentials.
  const ownerByTrip = new Map<number, number>();
  for (const p of places) {
    if (ownerByTrip.has(p.trip_id)) continue;
    const trip = db.prepare('SELECT user_id FROM trips WHERE id = ?').get(p.trip_id) as
      | { user_id: number }
      | undefined;
    if (trip) ownerByTrip.set(p.trip_id, trip.user_id);
  }

  const update = db.prepare(`
    UPDATE places SET
      lat = ?, lng = ?,
      osm_id = COALESCE(?, osm_id),
      google_place_id = COALESCE(?, google_place_id),
      google_ftid = COALESCE(?, google_ftid),
      address = COALESCE(address, ?),
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  const cache = new Map<string, ReturnType<typeof pickBestGeocodeHit>>();
  let ok = 0;
  let fail = 0;

  for (const place of places) {
    const userId = ownerByTrip.get(place.trip_id);
    if (!userId) {
      console.warn(`skip #${place.id}: no trip owner`);
      fail++;
      continue;
    }
    const query = [place.name, place.address].filter(Boolean).join(' ').trim();
    if (!query) {
      console.warn(`skip #${place.id}: empty query`);
      fail++;
      continue;
    }
    const cacheKey = `${userId}|${query.toLowerCase()}`;
    let hit = cache.get(cacheKey);
    if (hit === undefined) {
      try {
        const res = await searchPlaces(userId, query);
        hit = pickBestGeocodeHit(res.places || [], place.name, place.address);
        cache.set(cacheKey, hit);
        // Be kind to rate limits
        await new Promise((r) => setTimeout(r, 200));
      } catch (err) {
        console.warn(`search failed for #${place.id} "${query}":`, (err as Error).message);
        cache.set(cacheKey, null);
        hit = null;
      }
    }
    if (!hit || !hasValidCoords(hit.lat, hit.lng)) {
      console.warn(`no hit for #${place.id} "${query}"`);
      fail++;
      continue;
    }
    update.run(
      Number(hit.lat),
      Number(hit.lng),
      hit.osm_id ?? null,
      hit.google_place_id ?? null,
      hit.google_ftid ?? null,
      hit.address ?? null,
      place.id,
    );
    console.log(`ok #${place.id} ${place.name} → ${hit.lat}, ${hit.lng}`);
    ok++;
  }

  console.log(`Done. updated=${ok} failed=${fail}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
