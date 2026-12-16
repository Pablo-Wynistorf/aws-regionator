export const SCOPES = [
  { id: "commercial", label: "Commercial", color: "#3ddc97" },
  { id: "commercial-optin", label: "Opt-in", color: "#5ab0ff" },
  { id: "govcloud", label: "GovCloud", color: "#b18cff" },
  { id: "china", label: "China", color: "#ff6b6b" },
  { id: "iso", label: "ISO", color: "#f2c14e" },
  { id: "sovereign", label: "Sovereign", color: "#ff9900" },
  { id: "retail", label: "Retail", color: "#8b95a7" },
];

const COLOR_BY_SCOPE = Object.fromEntries(SCOPES.map((s) => [s.id, s.color]));

/**
 * Returns the map and badge color for a region scope.
 * @param {string} scope
 * @returns {string}
 */
export function scopeColor(scope) {
  return COLOR_BY_SCOPE[scope] || "#8b95a7";
}

export const LATENCY_BANDS = [
  { max: 50, label: "< 50 ms", color: "#3ddc97" },
  { max: 120, label: "< 120 ms", color: "#c6e05a" },
  { max: 220, label: "< 220 ms", color: "#f2c14e" },
  { max: Infinity, label: "220+ ms", color: "#ff6b6b" },
];

/**
 * Returns the color band for a latency in milliseconds.
 * @param {number} ms
 * @returns {string}
 */
export function latencyColor(ms) {
  return LATENCY_BANDS.find((b) => ms < b.max).color;
}
