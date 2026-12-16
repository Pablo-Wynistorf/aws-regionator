import { geoGraticule10, geoPath } from "d3-geo";
import { isFrontSide } from "./geo.js";

const GRATICULE = geoGraticule10();
const SPHERE = { type: "Sphere" };

const COLORS = {
  ocean: "#0b1324",
  oceanEdge: "#060b16",
  grid: "rgba(140, 170, 255, 0.07)",
  land: "#1c2b47",
  landEdge: "rgba(150, 185, 255, 0.35)",
  border: "rgba(150, 185, 255, 0.14)",
  glow: "rgba(90, 140, 255, 0.28)",
  label: "rgba(235, 241, 255, 0.92)",
  labelShadow: "rgba(5, 8, 18, 0.9)",
};

/**
 * Draws the ocean, grid, land and borders.
 * @param {CanvasRenderingContext2D} ctx
 * @param {import("d3-geo").GeoProjection} projection
 * @param {"globe" | "flat"} mode
 * @param {{ land: object, borders: object } | null} world
 */
function drawBase(ctx, projection, mode, world) {
  const path = geoPath(projection, ctx);
  const [cx, cy] = projection.translate();
  const r = projection.scale();

  if (mode === "globe") {
    const halo = ctx.createRadialGradient(cx, cy, r * 0.92, cx, cy, r * 1.18);
    halo.addColorStop(0, COLORS.glow);
    halo.addColorStop(1, "rgba(90, 140, 255, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
    ctx.fill();

    const ocean = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    ocean.addColorStop(0, "#14223f");
    ocean.addColorStop(1, COLORS.oceanEdge);
    ctx.fillStyle = ocean;
  } else {
    ctx.fillStyle = COLORS.ocean;
  }
  ctx.beginPath();
  path(SPHERE);
  ctx.fill();

  ctx.beginPath();
  path(GRATICULE);
  ctx.strokeStyle = COLORS.grid;
  ctx.lineWidth = 1;
  ctx.stroke();

  if (!world) return;
  ctx.beginPath();
  path(world.land);
  ctx.fillStyle = COLORS.land;
  ctx.fill();
  ctx.strokeStyle = COLORS.landEdge;
  ctx.lineWidth = 0.7;
  ctx.stroke();

  ctx.beginPath();
  path(world.borders);
  ctx.strokeStyle = COLORS.border;
  ctx.lineWidth = 0.6;
  ctx.stroke();
}

/**
 * Projects every shown region to screen space and returns the dots to draw and hit-test.
 * @param {object[]} regions Regions with coordinates.
 * @param {import("d3-geo").GeoProjection} projection
 * @param {"globe" | "flat"} mode
 * @param {(region: object) => string} colorOf
 * @returns {{ region: object, x: number, y: number, color: string }[]}
 */
export function projectDots(regions, projection, mode, colorOf) {
  const rotate = projection.rotate();
  const dots = [];
  for (const region of regions) {
    if (mode === "globe" && !isFrontSide(region.coordinates, rotate)) continue;
    const p = projection(region.coordinates);
    if (!p) continue;
    dots.push({ region, x: p[0], y: p[1], color: colorOf(region) });
  }
  return dots;
}

/**
 * Draws the region dots, their pulse rings and airport labels.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object[]} dots From projectDots.
 * @param {{ hovered: string | null, highlight: boolean, labels: boolean, time: number }} opts
 *   highlight pulses every dot (a search is active); labels draws airport codes.
 */
function drawDots(ctx, dots, { hovered, highlight, labels, time }) {
  for (const dot of dots) {
    const isHover = dot.region.regionCode === hovered;
    const size = isHover ? 7 : highlight ? 5.5 : 4.5;

    if (highlight || isHover) {
      const phase = (time / 1600 + dot.x * 0.003) % 1;
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, size + phase * 14, 0, Math.PI * 2);
      ctx.strokeStyle = dot.color;
      ctx.globalAlpha = 0.6 * (1 - phase);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.beginPath();
    ctx.arc(dot.x, dot.y, size + 4, 0, Math.PI * 2);
    ctx.fillStyle = dot.color;
    ctx.globalAlpha = 0.18;
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.beginPath();
    ctx.arc(dot.x, dot.y, size, 0, Math.PI * 2);
    if (dot.region.status === "GA") {
      ctx.fillStyle = dot.color;
      ctx.fill();
      ctx.strokeStyle = isHover ? "#ffffff" : "rgba(5, 8, 18, 0.85)";
      ctx.lineWidth = isHover ? 2 : 1.2;
    } else {
      ctx.fillStyle = "rgba(5, 8, 18, 0.85)";
      ctx.fill();
      ctx.strokeStyle = dot.color;
      ctx.lineWidth = 2;
    }
    ctx.stroke();
  }

  if (!labels) return;
  ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textBaseline = "middle";
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.labelShadow;
  ctx.fillStyle = COLORS.label;
  const placed = [];
  for (const dot of dots) {
    // Skip a label that would overlap one already drawn; the tooltip still names the dot.
    if (placed.some((p) => Math.abs(p.x - dot.x) < 32 && Math.abs(p.y - dot.y) < 13)) continue;
    placed.push(dot);
    ctx.strokeText(dot.region.airport, dot.x + 9, dot.y);
    ctx.fillText(dot.region.airport, dot.x + 9, dot.y);
  }
}

/**
 * Draws one full frame of the map.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ width: number, height: number, projection: object, mode: string, world: object | null,
 *   dots: object[], hovered: string | null, highlight: boolean, labels: boolean, time: number }} frame
 */
export function drawFrame(ctx, frame) {
  ctx.clearRect(0, 0, frame.width, frame.height);
  drawBase(ctx, frame.projection, frame.mode, frame.world);
  drawDots(ctx, frame.dots, frame);
}
