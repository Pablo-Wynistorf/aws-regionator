/**
 * Scores how well a region matches a search query. Higher is better, 0 is no match.
 * @param {object} region Region entry from regions.json.
 * @param {string} query Raw search text.
 * @returns {number}
 */
export function scoreMatch(region, query) {
  const q = query.toLowerCase().trim();
  if (!q) return 1;
  const airport = region.airport.toLowerCase();
  const regionCode = region.regionCode.toLowerCase();
  const city = (region.city || "").toLowerCase();
  const longName = (region.longName || "").toLowerCase();
  const country = (region.country || "").toLowerCase();

  if (airport === q) return 100;
  if (regionCode === q) return 95;
  if (city === q) return 85;
  if (country === q) return 80;
  if (airport.startsWith(q)) return 70;
  if (regionCode.startsWith(q)) return 65;
  if (city.startsWith(q)) return 60;
  if (longName.startsWith(q)) return 55;
  if (country.startsWith(q)) return 50;
  if (searchText(region).includes(q)) return 20;
  return 0;
}

/**
 * Joins every searchable field of a region into one lowercase string.
 * @param {object} region
 * @returns {string}
 */
function searchText(region) {
  return [
    region.airport,
    region.regionCode,
    region.longName,
    region.partition,
    region.scope,
    region.city,
    region.country,
    region.countryCode,
    region.timezone,
    ...(region.aliases || []),
    ...(region.availabilityZones || []),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

/**
 * Returns the regions matching a query, best match first.
 * @param {object[]} regions
 * @param {string} query
 * @returns {object[]}
 */
export function searchRegions(regions, query) {
  return regions
    .map((region) => ({ region, score: scoreMatch(region, query) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.region.airport.localeCompare(b.region.airport))
    .map((r) => r.region);
}
