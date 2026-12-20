import { useState } from "react";
import { explainFindings } from "../services/scanService";
import { getErrorMessage } from "../utils/getErrorMessage";

export default function FindingCard({ finding, scanId }) {
  const [ai, setAi] = useState(finding.ai || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const lineText =
    finding.endLine > finding.line
      ? `Lines ${finding.line}-${finding.endLine}`
      : `Line ${finding.line}`;

  const handleExplain = async (regenerate = false) => {
    setLoading(true);
    setError("");

    try {
      const data = await explainFindings(scanId, [finding._id], regenerate);
      const result = data.results[0];

      if (result.status === "failed") {
        setError(result.error);
      } else {
        setAi(result.ai);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <article className={`card finding finding-${finding.severity}`}>
      <header className="finding-header">
        <h3 className="finding-title">{finding.title}</h3>
        <div className="finding-badges">
          <span className={`badge badge-${finding.severity}`}>
            {finding.severity}
          </span>
          <span className={`badge badge-${finding.kind}`}>{finding.kind}</span>
        </div>
      </header>

      <p className="finding-meta">
        <span>{finding.fileName}</span> · <span>{lineText}</span> ·{" "}
        <code className="rule-id">{finding.ruleId}</code>
      </p>

      <p className="finding-message">{finding.message}</p>

      {finding.evidence && (
        <pre className="code-block">
          <code>{finding.evidence}</code>
        </pre>
      )}

      <p className="finding-explanation muted">{finding.explanation}</p>

      {finding.kind === "potential" && (
        <p className="finding-note">
          Potential issue: this is a pattern-based warning. Please review the
          code yourself to confirm whether it is a real problem.
        </p>
      )}

      <div className="finding-actions">
        {!ai ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => handleExplain(false)}
            disabled={loading}
          >
            {loading ? "Asking the AI..." : "Explain with AI"}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => handleExplain(true)}
            disabled={loading}
          >
            {loading ? "Asking the AI..." : "Regenerate explanation"}
          </button>
        )}
      </div>

      {error && (
        <div className="notice notice-error ai-error" role="alert">
          {error} The analyzer explanation above is still valid.
        </div>
      )}

      {ai && (
        <section className="ai-box" aria-label="AI explanation">
          <p className="ai-label">
            AI explanation{" "}
            <span className="muted">
              · based on the analyzer result above · {ai.model}
            </span>
          </p>

          <h4>In simple words</h4>
          <p>{ai.explanation}</p>

          <h4>Why it happens</h4>
          <p>{ai.cause}</p>

          <h4>Possible impact</h4>
          <p>{ai.impact}</p>

          <h4>How to fix it</h4>
          <p>{ai.solution}</p>

          {ai.correctedCode && (
            <>
              <h4>Corrected code example</h4>
              <pre className="code-block">
                <code>{ai.correctedCode}</code>
              </pre>
            </>
          )}

          {ai.prevention?.length > 0 && (
            <>
              <h4>How to prevent it</h4>
              <ul>
                {ai.prevention.map((tip, index) => (
                  <li key={index}>{tip}</li>
                ))}
              </ul>
            </>
          )}

          <p className="ai-disclaimer muted">
            AI can make mistakes. Please test any corrected code yourself
            before using it.
          </p>
        </section>
      )}
    </article>
  );
}