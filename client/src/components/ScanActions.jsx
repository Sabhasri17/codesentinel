import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getScanHistory } from "../services/scanService";
import ReportButtons from "./ReportButtons";

export default function ScanActions({ scanId, fileName, version }) {
  const [history, setHistory] = useState({ key: "", scans: [] });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await getScanHistory(scanId);
        if (!cancelled) setHistory({ key: scanId, scans: data.scans });
      } catch {
        // The history is optional, so a failure just hides it
        if (!cancelled) setHistory({ key: scanId, scans: [] });
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [scanId]);

  const chain = history.key === scanId ? history.scans : [];
  const current = chain.find((item) => item._id === scanId);
  const parentId = current?.parentScan;

  return (
    <section className="card scan-actions" aria-label="Fix verification">
      <div className="scan-actions-row">
        <div>
          <h2>Fixed the issues?</h2>
          <p className="muted">
            Edit the code and scan it again. CodeSentinel shows what was
            resolved, what remains and what is new.
          </p>
        </div>

        <div className="scan-actions-buttons">
          <Link to={`/scans/${scanId}/rescan`} className="btn btn-primary">
            Verify a fix
          </Link>
          {parentId && (
            <Link to={`/compare/${parentId}/${scanId}`} className="btn btn-ghost">
              Compare with previous version
            </Link>
          )}
        </div>
      </div>

      {chain.length > 1 && (
        <>
          <h3 className="chain-title">Improvement history</h3>
          <ol className="chain">
            {chain.map((item) => (
              <li
                key={item._id}
                className={item._id === scanId ? "chain-item current" : "chain-item"}
              >
                <Link to={`/scans/${item._id}`}>v{item.version || 1}</Link>
                <span className="chain-score">{item.score?.total ?? "—"}</span>
                <span className="muted">{item.summary?.total ?? 0} issues</span>
              </li>
            ))}
          </ol>
        </>
      )}

      <h3 className="chain-title">Report</h3>
      <ReportButtons scanId={scanId} fileName={fileName} version={version} />
    </section>
  );
}