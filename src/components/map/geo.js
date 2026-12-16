import { geoCentroid, geoDistance, geoNaturalEarth1, geoOrthographic } from "d3-geo";
import { feature, mesh } from "topojson-client";
import coarseUrl from "world-atlas/countries-110m.json?url";
import detailedUrl from "world-atlas/countries-50m.json?url";

export const DEFAULT_ROTATE = [-10, -25];
export const MIN_ZOOM = 0.8;
export const MAX_ZOOM = 14;

/**
 * Loads one Natural Earth TopoJSON file and returns the land and the borders between countries.
 * @param {string} url
 * @returns {Promise<{ land: object, borders: object }>}
 */
async function loadWorld(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const topo = await res.json();
  return {
    land: feature(topo, topo.objects.land),
    borders: mesh(topo, topo.objects.countries, (a, b) => a !== b),
  };
}

/**
 * Loads the coarse map first (fast first paint), then the detailed one.
 * @param {(level: "coarse" | "detailed", world: object) => void} onLoad
 */
export function loadWorlds(onLoad) {
  loadWorld(coarseUrl)
    .then((w) => onLoad("coarse", w))
    .then(() => loadWorld(detailedUrl))
    .then((w) => onLoad("detailed", w))
    .catch((err) => console.warn("Could not load world map:", err));
}

/**
 * Builds the d3 projection for the current view.
 * @param {{ mode: "globe" | "flat", rotate: number[], zoom: number, panY: number }} view
 * @param {number} width CSS pixels.
 * @param {number} height CSS pixels.
 * @returns {import("d3-geo").GeoProjection}
 */
export function makeProjection(view, width, height) {
  if (view.mode === "globe") {
    const radius = Math.min(width, height) / 2 - 16;
    return geoOrthographic()
      .rotate(view.rotate)
      .scale(radius * view.zoom)
      .translate([width / 2, height / 2])
      .clipAngle(90)
      .precision(0.3);
  }
  const base = geoNaturalEarth1().fitExtent([[12, 12], [width - 12, height - 12]], { type: "Sphere" }).scale();
  return geoNaturalEarth1()
    .rotate([view.rotate[0], 0])
    .scale(base * view.zoom)
    .translate([width / 2, height / 2 + view.panY])
    .precision(0.3);
}

/**
 * Reports whether a point is on the visible side of the globe.
 * @param {number[]} coords [lon, lat]
 * @param {number[]} rotate Projection rotation.
 * @returns {boolean}
 */
export function isFrontSide(coords, rotate) {
  return geoDistance(coords, [-rotate[0], -rotate[1]]) < Math.PI / 2 - 0.01;
}

/**
 * Works out where to look so a set of points fills the view.
 * @param {number[][]} points [lon, lat] pairs.
 * @returns {{ center: number[], zoom: number }}
 */
export function frameFor(points) {
  const centroid = geoCentroid({ type: "MultiPoint", coordinates: points });
  // Points spread evenly round the world have no centroid; fall back to the first one.
  const center = Number.isFinite(centroid[0]) ? centroid : points[0];
  const spread = Math.max(0, ...points.map((p) => geoDistance(p, center)));
  const zoom = 1 / Math.sin(Math.min(spread + 0.22, Math.PI / 2));
  return { center, zoom: Math.min(Math.max(zoom, 1), 5) };
}

/**
 * Moves an angle a step toward a target along the shorter way round.
 * @param {number} current Degrees.
 * @param {number} target Degrees.
 * @param {number} t Step size, 0 to 1.
 * @returns {number}
 */
export function easeAngle(current, target, t) {
  const diff = ((target - current + 540) % 360) - 180;
  return current + diff * t;
}
