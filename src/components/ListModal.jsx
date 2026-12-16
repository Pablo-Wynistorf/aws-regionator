import { useEffect, useState } from "react";
import { useCopy } from "./Toast.jsx";

/**
 * A modal with a filterable table and a "Copy all" button.
 * @param {{ title: string, subtitle?: string, columns: string[], rows: string[][],
 *   copyText: string, onClose: () => void }} props
 *   Each row is a list of cell strings; the filter matches any cell.
 */
export default function ListModal({ title, subtitle, columns, rows, copyText, onClose }) {
  const [filter, setFilter] = useState("");
  const copy = useCopy();

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.classList.add("no-scroll");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("no-scroll");
    };
  }, [onClose]);

  const q = filter.trim().toLowerCase();
  const visible = q ? rows.filter((row) => row.some((cell) => cell.toLowerCase().includes(q))) : rows;

  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal glass" role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-header">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => copy(copyText, `${rows.length} lines`)}>
              Copy all
            </button>
            <button type="button" className="btn icon" onClick={onClose} aria-label="Close">
              ×
            </button>
          </div>
        </header>
        <input
          className="modal-filter"
          type="search"
          placeholder="Filter this list..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          autoFocus
        />
        <div className="modal-body">
          <table className="table">
            <thead>
              <tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.join("|")}>
                  {row.map((cell, i) => (
                    <td key={i}>
                      <button type="button" className="copy" onClick={() => copy(cell)}>{cell}</button>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!visible.length && <p className="muted center">Nothing matches.</p>}
        </div>
      </div>
    </div>
  );
}
