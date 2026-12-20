import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import FindingCard from "../components/FindingCard";
import ScoreCard from "../components/ScoreCard";
import StatCard from "../components/StatCard";
import { getScan, getScanFindings } from "../services/scanService";
import { formatDateTime } from "../utils/formatDate";
import { getErrorMessage } from "../utils/getErrorMessage";
import ScanActions from "../components/ScanActions";
import ScanProject from "../components/ScanProject";

const SEVERITY_LABELS = {
  critical: "Critical",
  warning: "Warning",
  suggestion: "Suggestion",
};

const CATEGORY_LABELS = {
  bug: "Bug",
  security: "Security",
  syntax: "Syntax",
  complexity: "Complexity",
  maintainability: "Maintainability",
  style: "Style",
  duplicate: "Duplicate code",
};

// Simple horizontal bars that show how many findings of each kind
function DistributionBars({ title, data, labels, tones }) {
  const entries = Object.entries(data || {}).filter(([, count]) => count > 0);
  const max = Math.max(1, ...entries.map(([, count]) => count));

  return (
    <div className="card dist-card">
      <h3>{title}</h3>

      {entries.length === 0 ? (
        <p className="muted">No findings.</p>
      ) : (
        <ul className="dist-list">
          {entries.map(([key, count]) => (
            <li key={key}>
              <span className="dist-label">{labels[key] || key}</span>
              <div className="bar">
                <div
                  className={`bar-fill ${tones ? tones[key] || "" : ""}`}
                  style={{ width: `${(count / max) * 100}%` }}
                />
              </div>
              <span className="dist-count">{count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ScanResult({ id }) {
  const [state, setState] = useState({
    status: "loading",
    scan: null,
    findings: [],
    error: "",
  });
  const [severity, setSeverity] = useState("all");
  const [kind, setKind] = useState("all");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const [scanData, findingsData] = await Promise.all([
          getScan(id),
          getScanFindings(id),
        ]);

        if (!cancelled) {
          setState({
            status: "ready",
            scan: scanData.scan,
            findings: findingsData.findings,
            error: "",
          });
        }
      } catch (err) {
        if (!cancelled) {
          setState({
            status: "error",
            scan: null,
            findings: [],
            error: getErrorMessage(err),
          });
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [id]);

  const filtered = useMemo(
    () =>
      state.findings.filter(
        (finding) =>
          (severity === "all" || finding.severity === severity) &&
          (kind === "all" || finding.kind === kind)
      ),
    [state.findings, severity, kind]
  );

  if (state.status === "loading") {
    return (
      <div className="center-note" role="status" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <p className="muted">Loading scan...</p>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <>
        <Link to="/editor" className="back-link">
          ← Back to editor
        </Link>
        <div className="notice notice-error" role="alert">
          {state.error}
        </div>
      </>
    );
  }

  const { scan, findings } = state;
  const { summary, metrics, score } = scan;

  return (
    <>
      <Link to="/editor" className="back-link">
        ← New analysis
      </Link>

      <div className="result-header">
        <h1 className="page-title">{scan.fileName}</h1>
        <p className="result-meta">
          {scan.language} · scanned {formatDateTime(scan.createdAt)}
        </p>
      </div>
      
      <ScanProject scanId={scan._id} project={scan.project} />
      <ScanActions
        scanId={scan._id}
        fileName={scan.fileName}
        version={scan.version || 1}
      />
      {score ? (
        <ScoreCard score={score} />
      ) : (
        <div className="notice notice-info" role="status">
          This scan has no quality score yet. Analyze the code again to get one.
        </div>
      )}

      <section className="stat-grid result-stats" aria-label="Scan summary">
        <StatCard label="Total issues" value={summary.total} />
        <StatCard label="Critical" value={summary.critical} />
        <StatCard label="Warnings" value={summary.warning} />
        <StatCard label="Suggestions" value={summary.suggestion} />
        <StatCard
          label="Confirmed"
          value={summary.confirmed}
          hint="Reported with certainty"
        />
        <StatCard
          label="Potential"
          value={summary.potential}
          hint="Needs a human check"
        />
      </section>

      {summary.truncated && (
        <div className="notice notice-info" role="status">
          This code has a very large number of issues. Only the first 500 are
          shown.
        </div>
      )}

      {score && (
        <>
          <h2 className="section-heading">Issue distribution</h2>
          <div className="dist-grid">
            <DistributionBars
              title="By severity"
              data={score.distribution?.severity}
              labels={SEVERITY_LABELS}
              tones={{
                critical: "bar-critical",
                warning: "bar-warning",
                suggestion: "bar-suggestion",
              }}
            />
            <DistributionBars
              title="By category"
              data={score.distribution?.category}
              labels={CATEGORY_LABELS}
            />
          </div>

          <h2 className="section-heading">How to improve the score</h2>
          {score.recommendations?.length > 0 ? (
            <>
              <p className="muted rec-intro">
                The estimated gain is calculated by scoring the code again
                without that group of problems.
              </p>
              <ol className="rec-list">
                {score.recommendations.map((item) => (
                  <li key={item.key} className="card rec">
                    <div className="rec-head">
                      <h3>{item.title}</h3>
                      {item.gain > 0 && (
                        <span className="badge badge-confirmed">
                          +{item.gain} points
                        </span>
                      )}
                    </div>
                    <p className="muted">{item.detail}</p>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <div className="notice notice-success" role="status">
              Nothing to improve here. No findings were reported.
            </div>
          )}
        </>
      )}

      <h2 className="section-heading">Code metrics</h2>
      <section className="card">
        <dl className="metrics-list">
          <div>
            <dt>Lines of code</dt>
            <dd>{metrics.linesOfCode}</dd>
          </div>
          <div>
            <dt>Total lines</dt>
            <dd>{metrics.totalLines}</dd>
          </div>
          <div>
            <dt>Functions</dt>
            <dd>{metrics.functionCount}</dd>
          </div>
          <div>
            <dt>Highest complexity</dt>
            <dd>{metrics.maxComplexity}</dd>
          </div>
          <div>
            <dt>Average complexity</dt>
            <dd>{metrics.averageComplexity}</dd>
          </div>
          <div>
            <dt>Duplicate blocks</dt>
            <dd>{metrics.duplicateBlocks}</dd>
          </div>
          <div>
            <dt>Duplicated lines</dt>
            <dd>{metrics.duplicatedLines}</dd>
          </div>
        </dl>
      </section>

      <h2 className="section-heading">Analyzers used</h2>
      <ul className="analyzer-list">
        {scan.analyzers.map((analyzer) => (
          <li key={analyzer.name} className="chip">
            {analyzer.name} {analyzer.version}
            {analyzer.status === "ok" ? " ✓" : " (failed)"}
          </li>
        ))}
      </ul>

      <h2 className="section-heading">Findings</h2>

      {findings.length === 0 ? (
        <div className="notice notice-success" role="status">
          No issues were found by the analyzers. This does not guarantee that
          the code has no bugs.
        </div>
      ) : (
        <>
          <div className="filters">
            <label>
              Severity
              <select
                className="select"
                value={severity}
                onChange={(event) => setSeverity(event.target.value)}
              >
                <option value="all">All</option>
                <option value="critical">Critical</option>
                <option value="warning">Warning</option>
                <option value="suggestion">Suggestion</option>
              </select>
            </label>

            <label>
              Type
              <select
                className="select"
                value={kind}
                onChange={(event) => setKind(event.target.value)}
              >
                <option value="all">All</option>
                <option value="confirmed">Confirmed</option>
                <option value="potential">Potential</option>
              </select>
            </label>

            <span className="muted" aria-live="polite">
              Showing {filtered.length} of {findings.length}
            </span>
          </div>

          {filtered.length === 0 ? (
            <p className="muted">No findings match the selected filters.</p>
          ) : (
            <div className="finding-list">
              {filtered.map((finding) => (
                <FindingCard
                  key={finding._id}
                  finding={finding}
                  scanId={scan._id}
                />
              ))}
            </div>
          )}
        </>
      )}

      <details className="card details-card">
        <summary>Show submitted code</summary>
        <pre className="code-block">
          <code>{scan.code}</code>
        </pre>
      </details>
    </>
  );
}

export default function ScanResultPage() {
  const { id } = useParams();
  // The key makes React start fresh when the scan id changes
  return <ScanResult key={id} id={id} />;
}