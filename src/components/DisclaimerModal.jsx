import { useState } from "react";
import { readFlag, writeFlag } from "../lib/browser.js";

const ACK_KEY = "regionator_disclaimer_ack";

/**
 * First-visit disclaimer that blocks the page until the user accepts it.
 */
export default function DisclaimerModal() {
  const [open, setOpen] = useState(() => !readFlag(ACK_KEY));
  if (!open) return null;

  const accept = () => {
    writeFlag(ACK_KEY, true);
    setOpen(false);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal glass disclaimer" role="dialog" aria-modal="true" aria-labelledby="disclaimerTitle">
        <h2 id="disclaimerTitle">Before you continue</h2>
        <p>
          <strong>AWS Regionator</strong> is an independent, unofficial tool. It is not affiliated with, maintained,
          or endorsed by Amazon Web Services, Inc.
        </p>
        <p>
          Region metadata in <code>regions.json</code> is community-curated and may be incomplete or outdated. Live
          service and IP data come from public AWS endpoints with no guarantee of availability or accuracy.
        </p>
        <p className="muted">Use this tool for reference only. Verify anything critical against official AWS sources.</p>
        <button type="button" className="btn primary" onClick={accept} autoFocus>
          I understand, continue
        </button>
      </div>
    </div>
  );
}
