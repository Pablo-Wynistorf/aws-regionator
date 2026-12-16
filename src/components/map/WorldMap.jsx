import { useEffect, useMemo, useRef, useState } from "react";
import { latencyColor, LATENCY_BANDS, scopeColor, SCOPES } from "../../lib/scopes.js";
import { prefersReducedMotion, readFlag, writeFlag } from "../../lib/browser.js";
import { DEFAULT_ROTATE, easeAngle, frameFor, loadWorlds, makeProjection, MAX_ZOOM, MIN_ZOOM } from "./geo.js";
import { drawFrame, projectDots } from "./draw.js";

const FLAT_KEY = "regionator_map_flat";
const HIT_RADIUS = 12;
const IDLE_SPIN = 0.06; // degrees per frame
const NO_PING_COLOR = "#46506a";

/**
 * Interactive world map of AWS regions: a rotating globe or a flat Natural Earth map, drawn on canvas.
 * @param {{ regions: object[], shownCodes: Set<string> | null, pings: Map<string, object>,
 *   onSelect: (regionCode: string) => void }} props
 *   shownCodes limits the dots to a search result; null shows every region.
 */
export default function WorldMap({ regions, shownCodes, pings, onSelect }) {
  const canvasRef = useRef(null);
  const [mode, setMode] = useState(() => (readFlag(FLAT_KEY) ? "flat" : "globe"));
  const [colorMode, setColorMode] = useState("scope");
  const [tooltip, setTooltip] = useState(null);

  const hasPings = [...pings.values()].some((p) => p.status === "ok");
  useEffect(() => {
    if (hasPings) setColorMode("latency");
  }, [hasPings]);

  const shown = useMemo(
    () => regions.filter((r) => r.coordinates && (!shownCodes || shownCodes.has(r.regionCode))),
    [regions, shownCodes]
  );

  // Everything the animation loop reads lives in one ref, so the loop never restarts.
  const live = useRef(null);
  if (!live.current) {
    live.current = {
      view: { mode, rotate: [...DEFAULT_ROTATE], zoom: 1, panY: 0 },
      target: null,
      world: null,
      detailed: null,
      dots: [],
      hovered: null,
      drag: null,
      lastInput: 0,
      dirty: true,
    };
  }
  const s = live.current;
  s.props = { shown, highlight: Boolean(shownCodes), onSelect };
  s.colorOf = colorMode === "latency"
    ? (r) => (pings.get(r.regionCode)?.status === "ok" ? latencyColor(pings.get(r.regionCode).ms) : NO_PING_COLOR)
    : (r) => scopeColor(r.scope);
  s.dirty = true;

  useEffect(() => {
    loadWorlds((level, world) => {
      if (level === "coarse") s.world = world;
      else s.detailed = world;
      s.dirty = true;
    });
  }, [s]);

  // Point the view at the search result, or back to the default when the search is cleared.
  const focusKey = shownCodes ? [...shownCodes].sort().join(",") : "";
  useEffect(() => {
    if (!focusKey) {
      s.target = { rotate: [...DEFAULT_ROTATE], zoom: 1, panY: 0 };
      return;
    }
    const points = regions.filter((r) => r.coordinates && shownCodes.has(r.regionCode)).map((r) => r.coordinates);
    if (!points.length) return;
    const { center, zoom } = frameFor(points);
    s.target = { center, rotate: [-center[0], -center[1]], zoom };
  }, [focusKey, regions, s]);

  useEffect(() => {
    s.view.mode = mode;
    s.view.panY = 0;
    s.dirty = true;
    writeFlag(FLAT_KEY, mode === "flat");
  }, [mode, s]);

  // Canvas sizing, animation loop and pointer handling.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const reducedMotion = prefersReducedMotion();
    let width = 0;
    let height = 0;
    let raf = 0;
    let lastMove = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      s.dirty = true;
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    /** Moves the view one step toward its target and reports whether anything changed. */
    const step = (now) => {
      const v = s.view;
      if (s.target && !s.drag) {
        const t = reducedMotion ? 1 : 0.12;
        const goal = s.target;
        v.rotate[0] = easeAngle(v.rotate[0], goal.rotate[0], t);
        v.rotate[1] += (goal.rotate[1] - v.rotate[1]) * t;
        v.zoom += (goal.zoom - v.zoom) * t;
        v.panY += ((goal.panY ?? flatPanFor(goal)) - v.panY) * t;
        const done = Math.abs(((goal.rotate[0] - v.rotate[0] + 540) % 360) - 180) < 0.05
          && Math.abs(goal.rotate[1] - v.rotate[1]) < 0.05 && Math.abs(goal.zoom - v.zoom) < 0.005;
        if (done) s.target = null;
        return true;
      }
      const idle = !s.drag && !s.hovered && !s.props.highlight && now - s.lastInput > 4000;
      if (v.mode === "globe" && idle && !reducedMotion && v.zoom < 1.5) {
        v.rotate[0] += IDLE_SPIN;
        return true;
      }
      return false;
    };

    /** Vertical pan that puts a target's center in the middle of the flat map. */
    const flatPanFor = (goal) => {
      if (!goal.center) return 0;
      const p = makeProjection({ mode: "flat", rotate: goal.rotate, zoom: goal.zoom, panY: 0 }, width, height);
      return height / 2 - p(goal.center)[1];
    };

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden || !width) return;
      const moving = step(now);
      if (moving) lastMove = now;
      const pulsing = (s.props.highlight || s.hovered) && !reducedMotion;
      // Settled frames switch to the detailed map, so redraw once after motion stops.
      const settling = now - lastMove < 300;
      if (!moving && !pulsing && !s.dirty && !settling) return;
      s.dirty = false;

      const projection = makeProjection(s.view, width, height);
      const useDetailed = s.detailed && (!moving || s.view.zoom > 2);
      s.dots = projectDots(s.props.shown, projection, s.view.mode, s.colorOf);
      drawFrame(ctx, {
        width,
        height,
        projection,
        mode: s.view.mode,
        world: useDetailed ? s.detailed : s.world,
        dots: s.dots,
        hovered: s.hovered,
        highlight: s.props.highlight,
        labels: s.view.zoom > 1.8 || s.dots.length <= 12,
        time: now,
      });
    };
    raf = requestAnimationFrame(frame);

    const hitTest = (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      let best = null;
      let bestDist = HIT_RADIUS;
      for (const dot of s.dots) {
        const d = Math.hypot(dot.x - x, dot.y - y);
        if (d < bestDist) {
          best = dot;
          bestDist = d;
        }
      }
      return best ? { dot: best, x, y } : null;
    };

    const onDown = (e) => {
      s.drag = { x: e.clientX, y: e.clientY, rotate: [...s.view.rotate], panY: s.view.panY, moved: false };
      s.target = null;
      s.lastInput = performance.now();
      canvas.setPointerCapture(e.pointerId);
    };

    const onMove = (e) => {
      s.lastInput = performance.now();
      if (s.drag) {
        const dx = e.clientX - s.drag.x;
        const dy = e.clientY - s.drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) s.drag.moved = true;
        const k = 0.35 / s.view.zoom;
        s.view.rotate[0] = s.drag.rotate[0] + dx * k;
        if (s.view.mode === "globe") {
          s.view.rotate[1] = Math.max(-85, Math.min(85, s.drag.rotate[1] - dy * k));
        } else {
          s.view.panY = s.drag.panY + dy;
        }
        s.hovered = null;
        setTooltip(null);
        s.dirty = true;
        return;
      }
      const hit = hitTest(e);
      const code = hit?.dot.region.regionCode ?? null;
      if (code !== s.hovered) s.dirty = true;
      s.hovered = code;
      canvas.style.cursor = hit ? "pointer" : "grab";
      setTooltip(hit ? { region: hit.dot.region, x: hit.x, y: hit.y } : null);
    };

    const onUp = (e) => {
      const drag = s.drag;
      s.drag = null;
      if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
      if (drag && !drag.moved) {
        const hit = hitTest(e);
        if (hit) s.props.onSelect(hit.dot.region.regionCode);
      }
    };

    const onLeave = () => {
      s.hovered = null;
      setTooltip(null);
    };

    const onWheel = (e) => {
      e.preventDefault();
      s.target = null;
      s.lastInput = performance.now();
      const factor = Math.exp(-e.deltaY * 0.0015);
      s.view.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, s.view.zoom * factor));
      s.dirty = true;
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [s]);

  /**
   * Zooms in or out by a factor from the buttons.
   * @param {number} factor
   */
  const zoomBy = (factor) => {
    s.target = null;
    s.lastInput = performance.now();
    s.view.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, s.view.zoom * factor));
    s.dirty = true;
  };

  const resetView = () => {
    s.target = { rotate: [...DEFAULT_ROTATE], zoom: 1, panY: 0 };
  };

  const ping = tooltip && pings.get(tooltip.region.regionCode);
  const legend = colorMode === "latency"
    ? LATENCY_BANDS.map((b) => ({ label: b.label, color: b.color }))
    : SCOPES.filter((sc) => regions.some((r) => r.scope === sc.id));

  return (
    <div className="map">
      <div className="map-toolbar">
        <Segmented
          label="Projection"
          value={mode}
          onChange={setMode}
          options={[{ id: "globe", label: "Globe" }, { id: "flat", label: "Flat" }]}
        />
        <Segmented
          label="Dot color"
          value={colorMode}
          onChange={setColorMode}
          options={[{ id: "scope", label: "Scope" }, { id: "latency", label: "Latency", disabled: !hasPings }]}
        />
        <div className="map-zoom" role="group" aria-label="Zoom">
          <button type="button" onClick={() => zoomBy(1.4)} aria-label="Zoom in">+</button>
          <button type="button" onClick={() => zoomBy(1 / 1.4)} aria-label="Zoom out">-</button>
          <button type="button" onClick={resetView}>Reset</button>
        </div>
      </div>

      <div className="map-stage">
        <canvas ref={canvasRef} className="map-canvas" aria-label="World map of AWS regions" role="img" />
        {tooltip && (
          <div className="map-tooltip" style={{ left: tooltip.x, top: tooltip.y }} role="tooltip">
            <div className="map-tooltip-head">
              <span className="mono strong">{tooltip.region.airport}</span>
              <span className="mono">{tooltip.region.regionCode}</span>
            </div>
            <div>{tooltip.region.longName}</div>
            <div className="muted">
              {tooltip.region.city}, {tooltip.region.country}
              {tooltip.region.status !== "GA" ? ` · ${tooltip.region.status}` : ""}
            </div>
            {ping?.status === "ok" && (
              <div className="map-tooltip-ping" style={{ color: latencyColor(ping.ms) }}>{ping.ms} ms</div>
            )}
          </div>
        )}
        <div className="map-legend">
          {legend.map((item) => (
            <span key={item.label} className="map-legend-item">
              <span className="map-legend-dot" style={{ background: item.color }} />
              {item.label}
            </span>
          ))}
          <span className="map-legend-item">
            <span className="map-legend-dot hollow" />
            Not yet GA
          </span>
        </div>
        <p className="map-hint">Drag to rotate · scroll to zoom · click a dot to open it</p>
      </div>
    </div>
  );
}

/**
 * A row of toggle buttons where one is selected.
 * @param {{ label: string, value: string, onChange: (id: string) => void,
 *   options: { id: string, label: string, disabled?: boolean }[] }} props
 */
export function Segmented({ label, value, onChange, options }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          className={value === o.id ? "active" : ""}
          disabled={o.disabled}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
