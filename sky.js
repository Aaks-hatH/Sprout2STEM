/* GET /api/sky: the visitor's approximate position (from their IP) and the live weather there.
   The IP goes to ipwho.is for the lookup; it is never stored, logged or sent back to the page.
   Weather data by Open-Meteo.com (CC BY 4.0, free for non-commercial sites). */
const places = new Map(), weather = new Map(); /* in memory only */

async function cached(map, key, ms, load) {
  const hit = map.get(key);
  if (hit && Date.now() - hit.at < ms) return hit.value;
  const value = await load();
  if (map.size > 2000) map.clear();
  map.set(key, { at: Date.now(), value });
  return value;
}
const json = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(3500) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
};

module.exports = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const ip = req.ip;
    const place = await cached(places, ip, 12 * 36e5, async () => {
      const p = await json('https://ipwho.is/' + encodeURIComponent(ip) + '?fields=success,latitude,longitude');
      if (!p.success || !Number.isFinite(p.latitude) || !Number.isFinite(p.longitude)) throw new Error('no location');
      return { lat: Math.round(p.latitude * 10) / 10, lon: Math.round(p.longitude * 10) / 10 };
    });
    const now = await cached(weather, place.lat + ',' + place.lon, 15 * 6e4, async () => {
      const w = await json(`https://api.open-meteo.com/v1/forecast?latitude=${place.lat}&longitude=${place.lon}&current=cloud_cover,weather_code`);
      return { cloud: w.current.cloud_cover, code: w.current.weather_code };
    }).catch(() => null); /* no weather still leaves a correct sun and moon */
    res.json({ ...place, weather: now });
  } catch (e) {
    res.json({}); /* the page falls back to the visitor's time zone */
  }
};
