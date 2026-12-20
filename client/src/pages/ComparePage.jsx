import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import StatCard from "../components/StatCard";
import { compareScans } from "../services/scanService";
import { formatDateTime } from "../utils/formatDate";
import { getErrorMessage } from "../utils/getErrorMessage";

const VERDICT_TONES = {
  improved: "success",
  worse: "error",
  mixed: "info",
  unchanged: "info",
};

function verdictMessage(verdict, counts) {
  switch (verdict) {
    case "improved":
      return `Good progress: ${counts.resolved} issue(s) resolved and no new issues were introduced.`;
    case "worse":
      return `${counts.introduced} new issue(s) were introduced and none were resolved.`;
    case "mixed":
      return `${counts.resolved} issue(s) resolved, but ${counts.introduced} new issue(s) were introduced.`;
    default:
      return "No issues were resolved or introduced.";
  }
}

function FindingRow({ item, showPreviousLine }) {
  const moved =
    showPreviousLine && item.previousLine && item.previousLine !== item.line;

  return (
    <li className="cmp-row">
      <div className="cmp-row-head">
        <span className="cmp-title">{item.title}</span>
        <span className="finding-badges">
          <span className={`badge badge-${item.severity}`}>{item.severity}</span>
          <span className={`badge badge-${item.kind}`}>{item.kind}</span>
        </span>
      </div>

      <p className="finding-meta">
        Line {item.line}
        {moved ? ` (was line ${item.previousLine})` : ""} ·{" "}
        <code className="rule-id">{item.ruleId}</code>
      </p>

      {item.evidence && (
        <pre className="code-block">
          <code>{item.evidence}</code>
        </pre>
      )}
    </li>
  );
}

function ResultSection({ title, hint, items, emptyText, showPreviousLine }) {
  return (
    <section className="cmp-section" aria-label={title}>
      <h2 className="section-heading">
        {title} <span className="muted">({items.length})</span>
      </h2>
      <p className="muted cmp-hint">{hint}</p>

      {items.length === 0 ? (
        <p className="muted">{emptyText}</p>
      ) : (
        <ul className="cmp-list">
          {items.map((item, index) => (
            <FindingRow
              key={`${item.id || item.ruleId}-${index}`}
              item={item}
              showPreviousLine={showPreviousLine}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Comparison({ fromId, toId }) {
  const [state, setState] = useState({
    status: "loading",
    comparison: null,
    error: "",
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await compareScans(fromId, toId);
        if (!cancelled) {
          setState({ status: "ready", comparison: data.comparison, error: "" });
        }
      } catch (err) {
        if (!cancelled) {
          setState({ status: "error", comparison: null, error: getErrorMessage(err) });
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [fromId, toId]);

  if (state.status === "loading") {
    return (
      <div className="center-note" role="status" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <p className="muted">Comparing the scans...</p>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <>
        <Link to="/history" className="back-link">
          ← Back to history
        </Link>
        <div className="notice notice-error" role="alert">
          {state.error}
        </div>
      </>
    );
  }

  const { comparison } = state;
  const { from, to, counts, scoreChange, verdict } = comparison;

  const changeText =
    scoreChange === null ? "—" : `${scoreChange > 0 ? "+" : ""}${scoreChange}`;

  return (
    <>
      <Link to="/history" className="back-link">
        ← Back to history
      </Link>

      <div className="result-header">
        <h1 className="page-title">Fix verification</h1>
        <p className="result-meta">
          {from.fileName} · version {from.version} ({formatDateTime(from.createdAt)}) →{" "}
          {to.fileName} version {to.version} ({formatDateTime(to.createdAt)})
        </p>
      </div>

      <div className={`notice notice-${VERDICT_TONES[verdict]}`} role="status">
        {verdictMessage(verdict, counts)}
      </div>

      <section className="stat-grid" aria-label="Score comparison">
        <StatCard label="Score before" value={from.score ?? "—"} hint={from.rating || ""} />
        <StatCard label="Score after" value={to.score ?? "—"} hint={to.rating || ""} />
        <StatCard label="Score change" value={changeText} />
        <StatCard label="Resolved" value={counts.resolved} hint="Fixed" />
        <StatCard label="Remaining" value={counts.remaining} hint="Still there" />
        <StatCard label="New" value={counts.introduced} hint="Introduced" />
      </section>

      <div className="scan-actions-buttons cmp-actions">
        <Link to={`/scans/${to.id}`} className="btn btn-primary">
          View the new report
        </Link>
        <Link to={`/scans/${to.id}/rescan`} className="btn btn-ghost">
          Verify another fix
        </Link>
        <Link to={`/scans/${from.id}`} className="btn btn-ghost">
          View the earlier report
        </Link>
      </div>

      <ResultSection
        title="Resolved issues"
        hint="These issues were in the earlier scan and are gone now. The line numbers belong to the earlier scan."
        items={comparison.resolved}
        emptyText="No issues were resolved."
      />

      <ResultSection
        title="Remaining issues"
        hint="These issues are still in the code."
        items={comparison.remaining}
        emptyText="No issues remain."
        showPreviousLine
      />

      <ResultSection
        title="New issues"
        hint="These issues were not in the earlier scan. They appeared after the change."
        items={comparison.introduced}
        emptyText="No new issues were introduced."
      />

      <p className="score-note">
        Issues are matched by their rule and the text of the flagged line, not
        by line number. If you edit a flagged line but the same kind of problem
        is still there, it can show up as one resolved issue and one new issue.
      </p>
    </>
  );
}

export default function ComparePage() {
  const { fromId, toId } = useParams();
  // The key makes React start fresh when the scans change
  return <Comparison key={`${fromId}-${toId}`} fromId={fromId} toId={toId} />;
}