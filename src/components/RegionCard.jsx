import SpotlightCard from "./reactbits/SpotlightCard.jsx";
import { Copy } from "./Toast.jsx";
import { latencyColor, scopeColor } from "../lib/scopes.js";
import { pingUrl } from "../lib/ping.js";

/**
 * Shows the part of a text that matches the search query in a highlight.
 * @param {{ text: string, query: string }} props
 */
function Highlight({ text, query }) {
  const q = query.trim();
  if (!q || !text) return text ?? null;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

/**
 * The latency chip with a button to measure this one region.
 * @param {{ region: object, ping?: object, onPing: (region: object) => void }} props
 */
function LatencyChip({ region, ping, onPing }) {
  if (!pingUrl(region)) return <span className="chip muted" title="No public endpoint to ping">No public endpoint</span>;
  const pending = ping?.status === "pending";
  const label = pending ? "Pinging..." : ping?.status === "ok" ? `${ping.ms} ms` : ping?.status === "error" ? ping.error : "Ping";
  const color = ping?.status === "ok" ? latencyColor(ping.ms) : undefined;
  return (
    <button
      type="button"
      className={`chip latency ${pending ? "pending" : ""}`}
      style={color ? { "--chip-color": color } : undefined}
      onClick={() => onPing(region)}
      disabled={pending}
      title="HTTP round trip from this browser to the region's DynamoDB endpoint"
    >
      <span className="latency-dot" />
      {label}
    </button>
  );
}

/**
 * One region in the results grid.
 * @param {{ region: object, query: string, services?: string[], ip?: object, ping?: object,
 *   onPing: (region: object) => void, onOpen: (kind: string, regionCode: string) => void }} props
 */
export default function RegionCard({ region, query, services, ip, ping, onPing, onOpen }) {
  const color = scopeColor(region.scope);
  const details = [
    ["City", region.city],
    ["Country", region.country && `${region.country} (${region.countryCode})`],
    ["Timezone", region.timezone],
    ["Launched", region.launchDate],
    ["Status", region.status],
  ].filter(([, v]) => v);

  return (
    <SpotlightCard
      className="region-card"
      spotlightColor={color}
      intensity={0.12}
      spotlightSize={320}
      style={{ "--scope-color": color }}
      id={`region-${region.regionCode}`}
    >
      <header className="region-head">
        <Copy value={region.airport} className="airport">
          <Highlight text={region.airport} query={query} />
        </Copy>
        <div className="region-names">
          <Copy value={region.regionCode} className="region-code mono">
            <Highlight text={region.regionCode} query={query} />
          </Copy>
          <Copy value={region.longName} className="long-name">
            <Highlight text={region.longName} query={query} />
          </Copy>
        </div>
        <LatencyChip region={region} ping={ping} onPing={onPing} />
      </header>

      <div className="badges">
        <span className="badge scope">{region.scope}</span>
        <span className="badge">{region.partition}</span>
        {services && (
          <button type="button" className="badge action" onClick={() => onOpen("services", region.regionCode)}>
            {services.length} services
          </button>
        )}
        {ip && (
          <button type="button" className="badge action" onClick={() => onOpen("prefixes", region.regionCode)}>
            {(ip.v4Count + ip.v6Count).toLocaleString()} IP prefixes
          </button>
        )}
      </div>

      <dl className="details">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd><Copy value={value}><Highlight text={value} query={query} /></Copy></dd>
          </div>
        ))}
        {region.aliases?.length > 0 && (
          <div className="wide">
            <dt>Also known as</dt>
            <dd>
              {region.aliases.map((a, i) => (
                <span key={a}>
                  {i > 0 && ", "}
                  <Copy value={a}><Highlight text={a} query={query} /></Copy>
                </span>
              ))}
            </dd>
          </div>
        )}
      </dl>

      {region.availabilityZones?.length > 0 && (
        <section className="card-section">
          <h4>Availability zones</h4>
          <div className="chips">
            {region.availabilityZones.map((az) => <Copy key={az} value={az} className="chip mono" />)}
          </div>
        </section>
      )}

      {ip && (
        <section className="card-section">
          <h4>Network</h4>
          <div className="stats">
            <div><strong>{ip.v4Count.toLocaleString()}</strong> IPv4</div>
            <div><strong>{ip.v6Count.toLocaleString()}</strong> IPv6</div>
            <div><strong>{ip.services.length}</strong> services</div>
            <div><strong>{ip.borderGroups.length}</strong> border groups</div>
          </div>
          <div className="chips">
            {ip.borderGroups.map((bg) => <Copy key={bg} value={bg} className="chip mono" />)}
          </div>
          <div className="card-actions">
            <button type="button" className="btn ghost" onClick={() => onOpen("prefixes", region.regionCode)}>IP prefixes</button>
            {services && <button type="button" className="btn ghost" onClick={() => onOpen("services", region.regionCode)}>Services</button>}
            <button type="button" className="btn ghost" onClick={() => onOpen("ipServices", region.regionCode)}>Services with IPs</button>
          </div>
        </section>
      )}
    </SpotlightCard>
  );
}
