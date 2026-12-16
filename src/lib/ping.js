// Browser latency checks against each region's public DynamoDB health endpoint.
// The /ping route needs no credentials and sends "Access-Control-Allow-Origin: *",
// so a plain fetch from any web page can time it.

const DOMAIN_BY_PARTITION = {
  "aws": "amazonaws.com",
  "aws-us-gov": "amazonaws.com",
  "aws-cn": "amazonaws.com.cn",
  "aws-eusc": "amazonaws.eu",
};

// Internal and classified scopes have no public endpoint.
const PRIVATE_SCOPES = new Set(["iso", "retail"]);

const SAMPLES = 3;
const TIMEOUT_MS = 5000;
const CONCURRENCY = 6;

/**
 * Returns the URL to ping for a region, or null when it has no public endpoint.
 * @param {object} region Region entry from regions.json.
 * @returns {string | null}
 */
export function pingUrl(region) {
  const domain = DOMAIN_BY_PARTITION[region.partition];
  if (!domain || PRIVATE_SCOPES.has(region.scope) || region.status !== "GA") return null;
  return `https://dynamodb.${region.regionCode}.${domain}/ping`;
}

/**
 * Times one request. The first request per host also pays for DNS and TLS,
 * so callers send a warm-up request before the measured ones.
 * @param {string} url
 * @returns {Promise<number>} Round-trip time in milliseconds.
 */
async function timeRequest(url) {
  const start = performance.now();
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return performance.now() - start;
}

/**
 * Returns the middle value of a list of numbers.
 * @param {number[]} values
 * @returns {number}
 */
export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Measures the HTTP round trip to one region: one warm-up, then the median of SAMPLES requests.
 * @param {object} region
 * @returns {Promise<{ status: "ok", ms: number } | { status: "error", error: string }>}
 */
export async function pingRegion(region) {
  const url = pingUrl(region);
  if (!url) return { status: "error", error: "No public endpoint" };
  try {
    await timeRequest(url);
    const samples = [];
    for (let i = 0; i < SAMPLES; i++) samples.push(await timeRequest(url));
    return { status: "ok", ms: Math.round(median(samples)) };
  } catch (err) {
    return { status: "error", error: err.name === "TimeoutError" ? "Timed out" : "Unreachable" };
  }
}

/**
 * Pings many regions with a small worker pool so parallel requests do not skew each other much.
 * @param {object[]} regions Regions to ping; ones without a public endpoint are skipped.
 * @param {(regionCode: string, result: object) => void} onResult Called as each region finishes.
 * @returns {Promise<void>}
 */
export async function pingRegions(regions, onResult) {
  const queue = regions.filter((r) => pingUrl(r));
  const worker = async () => {
    while (queue.length) {
      const region = queue.shift();
      onResult(region.regionCode, { status: "pending" });
      onResult(region.regionCode, await pingRegion(region));
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
}
