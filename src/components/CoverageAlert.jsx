import { useState } from "react";
import { useCopy } from "./Toast.jsx";
import { buildAiPrompt } from "../lib/aiPrompt.js";

/**
 * Small floating pill that warns when regions.json drifts from the live AWS data.
 * @param {{ regions: object[], coverage: { missing: object[], stale: object[] } }} props
 */
export default function CoverageAlert({ regions, coverage }) {
  const [open, setOpen] = useState(false);
  const copy = useCopy();
  const { missing, stale } = coverage;
  if (!missing.length && !stale.length) return null;

  const summary = missing.length ? `${missing.length} missing region${missing.length === 1 ? "" : "s"}` : `${stale.length} not reported`;

  return (
    <div className={`coverage ${missing.length ? "warn" : "info"} ${open ? "open" : ""}`} role="alert">
      <button type="button" className="coverage-pill" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="coverage-dot" />
        {summary}
      </button>
      {open && (
        <div className="coverage-body glass">
          {missing.length > 0 && (
            <section>
              <h4>{missing.length} missing from regions.json</h4>
              <p className="muted">AWS publishes these region codes. Add them to keep the local file in sync.</p>
              <table className="table">
                <thead><tr><th>Region code</th><th>Reported by</th></tr></thead>
                <tbody>
                  {missing.map((m) => (
                    <tr key={m.code}><td className="mono">{m.code}</td><td>{m.sources.join(", ")}</td></tr>
                  ))}
                </tbody>
              </table>
              <button type="button" className="btn primary" onClick={() => copy(buildAiPrompt(regions, coverage), "AI prompt")}>
                Copy AI prompt
              </button>
            </section>
          )}
          {stale.length > 0 && (
            <section>
              <h4>{stale.length} not reported by AWS</h4>
              <p className="muted">Marked commercial, but neither live endpoint reports them. Check they are still correct.</p>
              <table className="table">
                <thead><tr><th>Airport</th><th>Region code</th><th>Name</th></tr></thead>
                <tbody>
                  {stale.map((r) => (
                    <tr key={r.regionCode}><td>{r.airport}</td><td className="mono">{r.regionCode}</td><td>{r.longName}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
