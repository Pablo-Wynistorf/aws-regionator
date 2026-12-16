import { useCallback, useEffect, useMemo, useState } from "react";
import regionsFile from "../regions.json";
import Aurora from "./components/reactbits/Aurora.jsx";
import GradientText from "./components/reactbits/GradientText.jsx";
import ShinyText from "./components/reactbits/ShinyText.jsx";
import CountUp from "./components/reactbits/CountUp.jsx";
import WorldMap, { Segmented } from "./components/map/WorldMap.jsx";
import PingBoard from "./components/PingBoard.jsx";
import RegionCard from "./components/RegionCard.jsx";
import ListModal from "./components/ListModal.jsx";
import CoverageAlert from "./components/CoverageAlert.jsx";
import DisclaimerModal from "./components/DisclaimerModal.jsx";
import { searchRegions } from "./lib/search.js";
import { computeCoverage, fetchIpRanges, fetchServices, LIVE_ENDPOINTS } from "./lib/liveData.js";
import { pingRegion, pingRegions } from "./lib/ping.js";
import { readFlag, writeFlag } from "./lib/browser.js";

const REGIONS = regionsFile.regions;
const MAP_HIDDEN_KEY = "regionator_globe_collapsed";

const STATS = [
  { label: "Regions", value: REGIONS.length },
  { label: "Partitions", value: new Set(REGIONS.map((r) => r.partition)).size },
  { label: "Countries", value: new Set(REGIONS.map((r) => r.countryCode)).size },
  { label: "Availability zones", value: REGIONS.reduce((n, r) => n + (r.availabilityZones?.length || 0), 0) },
];

/**
 * Loads both live AWS sources; each one can fail on its own.
 * @returns {Promise<{ services: Map | null, ip: Map | null, syncDate: string | null, status: { text: string, level: string } }>}
 */
async function loadLive() {
  const [services, ip] = await Promise.allSettled([fetchServices(), fetchIpRanges()]);
  const parts = [];
  if (services.status === "fulfilled") parts.push(`${services.value.size} regions in the services table`);
  else parts.push("services table unavailable");
  if (ip.status === "fulfilled") {
    const sync = ip.value.syncDate ? ` (AWS sync ${ip.value.syncDate})` : "";
    parts.push(`IP ranges for ${ip.value.byRegion.size} regions${sync}`);
  } else parts.push("IP ranges unavailable");
  const failures = [services, ip].filter((r) => r.status === "rejected").length;
  return {
    services: services.status === "fulfilled" ? services.value : null,
    ip: ip.status === "fulfilled" ? ip.value.byRegion : null,
    status: {
      text: `${parts.join(" · ")} · ${new Date().toLocaleTimeString()}`,
      level: ["success", "warning", "error"][failures],
    },
  };
}

/**
 * Builds the table shown in the drill-down modal.
 * @param {{ kind: string, regionCode: string }} modal
 * @param {Map | null} services
 * @param {Map | null} ip
 * @returns {object} Props for ListModal.
 */
function modalContent({ kind, regionCode }, services, ip) {
  if (kind === "services") {
    const list = services.get(regionCode);
    return {
      title: `${regionCode} services`,
      subtitle: `${list.length} services from the Regional Services Table`,
      columns: ["Service"],
      rows: list.map((s) => [s]),
      copyText: list.join("\n"),
    };
  }
  const entry = ip.get(regionCode);
  if (kind === "prefixes") {
    return {
      title: `${regionCode} IP prefixes`,
      subtitle: `${entry.v4Count.toLocaleString()} IPv4 · ${entry.v6Count.toLocaleString()} IPv6 · ${entry.borderGroups.length} border groups`,
      columns: ["Prefix", "Version", "Service", "Border group"],
      rows: entry.prefixes.map((p) => [p.prefix, p.version, p.service || "", p.borderGroup || ""]),
      copyText: entry.prefixes.map((p) => p.prefix).join("\n"),
    };
  }
  const counts = new Map();
  for (const p of entry.prefixes) counts.set(p.service || "(unknown)", (counts.get(p.service || "(unknown)") || 0) + 1);
  const sorted = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return {
    title: `${regionCode} services with IP ranges`,
    subtitle: `${sorted.length} services from ip-ranges.json`,
    columns: ["Service", "Prefixes"],
    rows: sorted.map(([s, n]) => [s, String(n)]),
    copyText: sorted.map(([s, n]) => `${s}\t${n}`).join("\n"),
  };
}

export default function App() {
  const [query, setQuery] = useState("");
  const [live, setLive] = useState({ services: null, ip: null, status: { text: "Fetching live AWS data...", level: "warning" } });
  const [loadingLive, setLoadingLive] = useState(true);
  const [pings, setPings] = useState(() => new Map());
  const [pinging, setPinging] = useState(false);
  const [sortBy, setSortBy] = useState("match");
  const [mapHidden, setMapHidden] = useState(() => readFlag(MAP_HIDDEN_KEY));
  const [modal, setModal] = useState(null);

  const refreshLive = useCallback(async () => {
    setLoadingLive(true);
    setLive(await loadLive());
    setLoadingLive(false);
  }, []);

  useEffect(() => {
    refreshLive();
  }, [refreshLive]);

  const matches = useMemo(() => {
    const found = searchRegions(REGIONS, query);
    if (sortBy !== "latency") return found;
    const ms = (r) => (pings.get(r.regionCode)?.status === "ok" ? pings.get(r.regionCode).ms : Infinity);
    return [...found].sort((a, b) => ms(a) - ms(b));
  }, [query, sortBy, pings]);

  const shownCodes = useMemo(
    () => (query.trim() ? new Set(matches.map((r) => r.regionCode)) : null),
    [query, matches]
  );

  const coverage = useMemo(() => computeCoverage(REGIONS, live.services, live.ip), [live]);

  /**
   * Stores one ping result without losing the others.
   * @param {string} code
   * @param {object} result
   */
  const savePing = useCallback((code, result) => {
    setPings((prev) => new Map(prev).set(code, result));
  }, []);

  const pingAll = async () => {
    setPinging(true);
    setPings(new Map());
    await pingRegions(REGIONS, savePing);
    setPinging(false);
    setSortBy("latency");
  };

  const pingOne = async (region) => {
    savePing(region.regionCode, { status: "pending" });
    savePing(region.regionCode, await pingRegion(region));
  };

  const selectRegion = (code) => {
    setQuery(code);
    setTimeout(() => document.getElementById(`region-${code}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  };

  const toggleMap = () => {
    writeFlag(MAP_HIDDEN_KEY, !mapHidden);
    setMapHidden(!mapHidden);
  };

  const hasPings = [...pings.values()].some((p) => p.status === "ok");

  return (
    <>
      <div className="backdrop" aria-hidden="true">
        <Aurora colorStops={["#ff9900", "#5b3cff", "#1fb6ff"]} amplitude={1.1} blend={0.6} speed={0.6} opacity={0.4} mouseInteraction={false} />
      </div>

      <CoverageAlert regions={REGIONS} coverage={coverage} />

      <header className="hero">
        <h1>
          <GradientText colors={["#ffb84d", "#ff7a59", "#9b7bff", "#4cc9ff", "#ffb84d"]} animationSpeed={10}>
            AWS Regionator
          </GradientText>
        </h1>
        <p className="tagline">
          <ShinyText text="Every AWS region on one map. Search, inspect and ping them from your browser." speed={4} color="#9aa6c2" shineColor="#ffffff" />
        </p>
        <div className="hero-stats">
          {STATS.map((s) => (
            <div key={s.label} className="hero-stat">
              <CountUp to={s.value} duration={1.6} className="hero-stat-value" />
              <span className="hero-stat-label">{s.label}</span>
            </div>
          ))}
        </div>
      </header>

      <main className="container">
        <div className="search glass">
          <svg className="search-icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Try FRA, us-east-1, Zurich, Germany, govcloud, iso..."
            autoComplete="off"
            autoFocus
            aria-label="Search regions"
          />
          <span className="search-count">{matches.length} result{matches.length === 1 ? "" : "s"}</span>
        </div>

        <div className={`live-status ${live.status.level}`}>
          <span className="live-dot" />
          <span>{live.status.text}</span>
          <button type="button" className="btn ghost small" onClick={refreshLive} disabled={loadingLive}>
            {loadingLive ? "Refreshing..." : "Refresh live data"}
          </button>
        </div>

        <section className="map-section glass" aria-label="World map of AWS regions">
          <header className="section-head">
            <h2>World map</h2>
            <button type="button" className="btn ghost small" onClick={toggleMap} aria-expanded={!mapHidden}>
              {mapHidden ? "Show" : "Hide"}
            </button>
          </header>
          {!mapHidden && (
            <div className="map-layout">
              <WorldMap regions={REGIONS} shownCodes={shownCodes} pings={pings} onSelect={selectRegion} />
              <PingBoard regions={REGIONS} pings={pings} running={pinging} onPingAll={pingAll} onSelect={selectRegion} />
            </div>
          )}
        </section>

        <div className="results-head">
          <h2>Regions</h2>
          <Segmented
            label="Sort"
            value={sortBy}
            onChange={setSortBy}
            options={[{ id: "match", label: "Best match" }, { id: "latency", label: "Fastest", disabled: !hasPings }]}
          />
        </div>

        {matches.length ? (
          <div className="results">
            {matches.map((region) => (
              <RegionCard
                key={region.regionCode}
                region={region}
                query={query}
                services={live.services?.get(region.regionCode)}
                ip={live.ip?.get(region.regionCode)}
                ping={pings.get(region.regionCode)}
                onPing={pingOne}
                onOpen={(kind, regionCode) => setModal({ kind, regionCode })}
              />
            ))}
          </div>
        ) : (
          <p className="empty glass">No regions match your search. Try a different term.</p>
        )}
      </main>

      <footer className="footer">
        <p>
          <strong>Disclaimer:</strong> independent, unofficial utility. Not affiliated with, maintained or endorsed by
          Amazon Web Services, Inc. Region metadata in <code>regions.json</code> is community-maintained and may be
          outdated.
        </p>
        <p>
          Live sources: <a href={LIVE_ENDPOINTS.services} target="_blank" rel="noopener">Regional Services Table</a> ·{" "}
          <a href={LIVE_ENDPOINTS.ipRanges} target="_blank" rel="noopener">IP Ranges</a> · Map data:{" "}
          <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a> · UI effects:{" "}
          <a href="https://reactbits.dev" target="_blank" rel="noopener">React Bits</a>
        </p>
      </footer>

      {modal && <ListModal {...modalContent(modal, live.services, live.ip)} onClose={() => setModal(null)} />}
      <DisclaimerModal />
    </>
  );
}
