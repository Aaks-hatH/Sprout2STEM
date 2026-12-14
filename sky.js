/* GET /api/sky: a position, the live weather there, and its time zone.
   With no query it uses the visitor's approximate position (from their IP). The page can also ask about somewhere else:
     ?lat=35.68&lon=139.69     a position
     ?place=Tokyo              a place name (Open-Meteo geocoding)
     ?ip=203.0.113.9           the position of another IP address
   The visitor's own IP goes to ipwho.is for the lookup; it is never stored, logged or sent back to the page.
   Weather data by Open-Meteo.com (CC BY 4.0, free for non-commercial sites). */
const net = require('net');
const places = new Map(), weather = new Map(), names = new Map(); /* in memory only */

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
const num = (v, max) => { const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN; return Number.isFinite(n) && Math.abs(n) <= max ? n : null; };

module.exports = async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const q = req.query || {};
    let lat = num(q.lat, 90), lon = num(q.lon, 180), name, tz;
    if (lat === null || lon === null) {
      lat = lon = null;
      const place = typeof q.place === 'string' ? q.place.trim().slice(0, 100) : '';
      if (place) {
        const g = await cached(names, place.toLowerCase(), 24 * 36e5, async () => {
          const r = await json('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=' + encodeURIComponent(place));
          const f = r.results && r.results[0];
          if (!f) throw new Error('unknown place');
          return { lat: f.latitude, lon: f.longitude, tz: f.timezone, name: [f.name, f.admin1, f.country].filter(Boolean).join(', ') };
        });
        ({ lat, lon, tz, name } = g);
      } else {
        const asked = typeof q.ip === 'string' && net.isIP(q.ip.trim()) ? q.ip.trim() : null;
        const ip = asked || req.ip;
        const p = await cached(places, ip, 12 * 36e5, async () => {
          const r = await json('https://ipwho.is/' + encodeURIComponent(ip) + '?fields=success,latitude,longitude');
          if (!r.success || !Number.isFinite(r.latitude) || !Number.isFinite(r.longitude)) throw new Error('no location');
          return { lat: Math.round(r.latitude * 10) / 10, lon: Math.round(r.longitude * 10) / 10 };
        });
        ({ lat, lon } = p);
      }
    }
    const rlat = Math.round(lat * 10) / 10, rlon = Math.round(lon * 10) / 10;
    const now = await cached(weather, rlat + ',' + rlon, 15 * 6e4, async () => {
      const w = await json(`https://api.open-meteo.com/v1/forecast?latitude=${rlat}&longitude=${rlon}&current=cloud_cover,weather_code,temperature_2m,wind_speed_10m,wind_direction_10m&wind_speed_unit=kmh&timezone=auto`);
      const c = w.current, ok = (v) => (Number.isFinite(v) ? v : null);
      return { cloud: c.cloud_cover, code: c.weather_code, temp: ok(c.temperature_2m), wind: ok(c.wind_speed_10m), windDir: ok(c.wind_direction_10m), tz: w.timezone }; /* wind in km/h, windDir = the compass direction it blows FROM */
    }).catch(() => null); /* no weather still leaves a correct sun and moon */
    res.json({
      lat: name ? Math.round(lat * 100) / 100 : rlat, lon: name ? Math.round(lon * 100) / 100 : rlon,
      ...(name ? { name } : {}), tz: (now && now.tz) || tz,
      weather: now && { cloud: now.cloud, code: now.code, temp: now.temp, wind: now.wind, windDir: now.windDir },
    });
  } catch (e) {
    res.json({}); /* the page falls back to the visitor's time zone */
  }
};
