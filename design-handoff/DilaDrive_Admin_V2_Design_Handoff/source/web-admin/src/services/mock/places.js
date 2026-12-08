// Demonstration locations and a replaceable routing adapter. Not a real routing provider.
export const PLACES = [
  ['klia1', 'KLIA Terminal 1', 'Sepang, Selangor', 2.7456, 101.7099, true],
  ['klia2', 'KLIA Terminal 2', 'Sepang, Selangor', 2.7433, 101.6860, true],
  ['szb', 'Subang Airport (SZB)', 'Subang, Selangor', 3.1306, 101.5490, true],
  ['klsentral', 'KL Sentral', 'Brickfields, Kuala Lumpur', 3.1340, 101.6860],
  ['klcc', 'Suria KLCC', 'Kuala Lumpur City Centre', 3.1579, 101.7123],
  ['midvalley', 'Mid Valley Megamall', 'Lingkaran Syed Putra, Kuala Lumpur', 3.1176, 101.6773],
  ['bangsar', 'Bangsar Village', 'Bangsar, Kuala Lumpur', 3.1306, 101.6710],
  ['ampang', 'Ampang Point', 'Ampang, Selangor', 3.1590, 101.7500],
  ['sunway', 'Sunway Pyramid', 'Bandar Sunway, Selangor', 3.0729, 101.6071],
  ['ss2', 'SS2 Commercial Centre', 'Petaling Jaya, Selangor', 3.1177, 101.6230],
  ['shahalam', 'Shah Alam City Centre', 'Seksyen 14, Shah Alam', 3.0738, 101.5183],
  ['portklang', 'Port Klang Cruise Terminal', 'Pulau Indah, Selangor', 2.9400, 101.3000],
  ['cyberjaya', 'Cyberjaya Transport Terminal', 'Cyberjaya, Selangor', 2.9213, 101.6559],
  ['putrajaya', 'Putrajaya Sentral', 'Presint 7, Putrajaya', 2.9317, 101.6710],
  ['kajang', 'Kajang Town', 'Kajang, Selangor', 2.9935, 101.7880],
  ['genting', 'Genting Highlands', 'Bentong, Pahang', 3.4236, 101.7932],
  ['seremban', 'Seremban Sentral', 'Seremban, Negeri Sembilan', 2.7190, 101.9410],
  ['melaka', 'Jonker Street', 'Melaka City, Melaka', 2.1955, 102.2478],
  ['ipoh', 'Ipoh Old Town', 'Ipoh, Perak', 4.5975, 101.0764],
].map(([id, name, area, lat, lon, airport]) => ({ id, name, area, lat, lon, airport: !!airport }));
export const placeById = (id) => PLACES.find((p) => p.id === id);
export const isAirportTransfer = (a, b) => !!(placeById(a)?.airport || placeById(b)?.airport);

/** Demo estimate derived from coordinates. A routing provider replaces this. */
export function estimateRoute(a, b) {
  const p = placeById(a), q = placeById(b);
  if (!p || !q || a === b) return { distanceKm: 0, durationMinutes: 0 };
  const r = Math.PI / 180, dLat = (q.lat - p.lat) * r, dLon = (q.lon - p.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(p.lat * r) * Math.cos(q.lat * r) * Math.sin(dLon / 2) ** 2;
  const distanceKm = Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3 * 100) / 100;
  return { distanceKm, durationMinutes: Math.max(30, Math.ceil(distanceKm * 1.5)) };
}
