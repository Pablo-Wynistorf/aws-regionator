import { latencyColor } from "../lib/scopes.js";
import { pingUrl } from "../lib/ping.js";

/**
 * Latency ranking of every pingable region, measured from this browser.
 * @param {{ regions: object[], pings: Map<string, object>, running: boolean,
 *   onPingAll: () => void, onSelect: (regionCode: string) => void }} props
 */
export default function PingBoard({ regions, pings, running, onPingAll, onSelect }) {
  const pingable = regions.filter(pingUrl);
  const done = pingable.filter((r) => ["ok", "error"].includes(pings.get(r.regionCode)?.status)).length;
  const ranked = pingable
    .map((r) => ({ region: r, ping: pings.get(r.regionCode) }))
    .filter((x) => x.ping?.status === "ok")
    .sort((a, b) => a.ping.ms - b.ping.ms);
  const failed = pingable.filter((r) => pings.get(r.regionCode)?.status === "error");
  const slowest = ranked.at(-1)?.ping.ms ?? 1;

  return (
    <aside className="ping-board glass">
      <header className="ping-head">
        <div>
          <h3>Latency from your browser</h3>
          <p className="muted">HTTP round trip to each region's DynamoDB endpoint. Median of 3 after a warm-up.</p>
        </div>
        <button type="button" className="btn primary" onClick={onPingAll} disabled={running}>
          {running ? `Pinging ${done}/${pingable.length}` : ranked.length ? "Ping again" : "Ping all regions"}
        </button>
      </header>

      {running && (
        <div className="progress" aria-hidden="true">
          <span style={{ width: `${(done / pingable.length) * 100}%` }} />
        </div>
      )}

      {ranked.length > 0 ? (
        <>
          <div className="fastest">
            <span className="muted">Closest region</span>
            <button type="button" className="fastest-name" onClick={() => onSelect(ranked[0].region.regionCode)}>
              {ranked[0].region.regionCode}
            </button>
            <span className="fastest-ms" style={{ color: latencyColor(ranked[0].ping.ms) }}>{ranked[0].ping.ms} ms</span>
          </div>
          <ol className="ping-list">
            {ranked.map(({ region, ping }) => (
              <li key={region.regionCode}>
                <button type="button" onClick={() => onSelect(region.regionCode)} title={region.longName}>
                  <span className="mono ping-code">{region.regionCode}</span>
                  <span className="ping-bar">
                    <span style={{ width: `${Math.max(4, (ping.ms / slowest) * 100)}%`, background: latencyColor(ping.ms) }} />
                  </span>
                  <span className="mono ping-ms">{ping.ms}</span>
                </button>
              </li>
            ))}
          </ol>
          {failed.length > 0 && (
            <p className="muted small">No answer from: {failed.map((r) => r.regionCode).join(", ")}</p>
          )}
        </>
      ) : (
        !running && (
          <p className="ping-empty muted">
            Measure which of the {pingable.length} public regions answer fastest from where you are.
            ISO, retail and not-yet-GA regions have no public endpoint.
          </p>
        )
      )}
    </aside>
  );
}
