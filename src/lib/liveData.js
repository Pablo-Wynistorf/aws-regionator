export const LIVE_ENDPOINTS = {
  services: "https://api.regional-table.region-services.aws.a2z.com/index.json",
  ipRanges: "https://ip-ranges.amazonaws.com/ip-ranges.json",
};

/**
 * Fetches JSON and throws on a non-2xx answer.
 * @param {string} url
 * @returns {Promise<any>}
 */
async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * Loads the AWS Regional Services Table and groups service names by region.
 * @returns {Promise<Map<string, string[]>>} regionCode -> sorted service names.
 */
export async function fetchServices() {
  const data = await getJson(LIVE_ENDPOINTS.services);
  const byRegion = new Map();
  for (const item of data.prices || []) {
    const region = item.attributes?.["aws:region"];
    const service = item.attributes?.["aws:serviceName"];
    if (!region || !service) continue;
    if (!byRegion.has(region)) byRegion.set(region, []);
    byRegion.get(region).push(service);
  }
  for (const list of byRegion.values()) list.sort((a, b) => a.localeCompare(b));
  return byRegion;
}

/**
 * Loads AWS ip-ranges.json and groups prefixes by region.
 * @returns {Promise<{ byRegion: Map<string, object>, syncDate: string | null }>}
 */
export async function fetchIpRanges() {
  const data = await getJson(LIVE_ENDPOINTS.ipRanges);
  const byRegion = new Map();

  const add = (p, prefix, version) => {
    if (!p.region) return;
    if (!byRegion.has(p.region)) byRegion.set(p.region, { prefixes: [], services: new Set(), borderGroups: new Set() });
    const entry = byRegion.get(p.region);
    entry.prefixes.push({ prefix, version, service: p.service, borderGroup: p.network_border_group });
    if (p.service) entry.services.add(p.service);
    if (p.network_border_group) entry.borderGroups.add(p.network_border_group);
  };
  for (const p of data.prefixes || []) add(p, p.ip_prefix, "IPv4");
  for (const p of data.ipv6_prefixes || []) add(p, p.ipv6_prefix, "IPv6");

  for (const entry of byRegion.values()) {
    entry.services = [...entry.services].sort();
    entry.borderGroups = [...entry.borderGroups].sort();
    entry.v4Count = entry.prefixes.filter((p) => p.version === "IPv4").length;
    entry.v6Count = entry.prefixes.length - entry.v4Count;
  }

  // AWS format: "2026-05-04-03-57-06" -> "2026-05-04"
  const syncDate = data.createDate?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
  return { byRegion, syncDate };
}

// Only these scopes are expected in AWS's public endpoints.
const PUBLIC_SCOPES = new Set(["commercial", "commercial-optin"]);

/**
 * Compares regions.json with the live AWS data.
 * @param {object[]} regions Local regions.
 * @param {Map | null} services Result of fetchServices, or null if it failed.
 * @param {Map | null} ipRanges byRegion from fetchIpRanges, or null if it failed.
 * @returns {{ missing: { code: string, sources: string[] }[], stale: object[] }}
 *   missing: codes AWS publishes that regions.json lacks; stale: public regions neither source reports.
 */
export function computeCoverage(regions, services, ipRanges) {
  if (!services && !ipRanges) return { missing: [], stale: [] };
  const local = new Set(regions.map((r) => r.regionCode));
  const sources = new Map();
  const note = (code, source) => {
    if (!code || code === "GLOBAL" || local.has(code)) return;
    if (!sources.has(code)) sources.set(code, []);
    sources.get(code).push(source);
  };
  for (const code of services?.keys() ?? []) note(code, "services");
  for (const code of ipRanges?.keys() ?? []) note(code, "ip-ranges");

  const missing = [...sources.entries()]
    .map(([code, srcs]) => ({ code, sources: srcs }))
    .sort((a, b) => a.code.localeCompare(b.code));

  const stale = regions.filter(
    (r) => PUBLIC_SCOPES.has(r.scope) && !services?.has(r.regionCode) && !ipRanges?.has(r.regionCode)
  );
  return { missing, stale };
}
