function getTone(total) {
  if (total >= 75) return "good";
  if (total >= 60) return "fair";
  return "poor";
}

export default function ScoreCard({ score }) {
  const method = score.method;

  return (
    <section className="card score-card" aria-labelledby="score-heading">
      <h2 id="score-heading" className="visually-hidden">
        Code quality score
      </h2>

      <div className="score-top">
        <div
          className={`score-ring score-${getTone(score.total)}`}
          style={{ "--pct": score.total }}
          role="img"
          aria-label={`Quality score ${score.total} out of 100`}
        >
          <div className="score-ring-inner">
            <span className="score-number">{score.total}</span>
            <span className="score-outof">/ 100</span>
          </div>
        </div>

        <div>
          <p className="score-rating">{score.rating}</p>
          <p className="muted">CodeSentinel quality score</p>
        </div>
      </div>

      <h3 className="breakdown-title">Score breakdown</h3>
      <ul className="breakdown">
        {score.components.map((part) => (
          <li key={part.key}>
            <div className="breakdown-row">
              <span>{part.label}</span>
              <span className="breakdown-value">
                {part.score} / {part.max}
              </span>
            </div>
            <div className="bar">
              <div
                className="bar-fill"
                style={{ width: `${(part.score / part.max) * 100}%` }}
              />
            </div>
            <p className="muted breakdown-details">{part.details}</p>
          </li>
        ))}

        {score.cap?.applied && (
          <li>
            <div className="breakdown-row">
              <span>Score limit</span>
              <span className="breakdown-value">{score.adjustment}</span>
            </div>
            <p className="muted breakdown-details">{score.cap.reason}</p>
          </li>
        )}
      </ul>

      <p className="score-note">
        This score is made for CodeSentinel. It is not an industry-standard
        metric, so use it to compare your own scans over time.
      </p>

      {method && (
        <details className="score-details">
          <summary>How is this score calculated?</summary>
          <ol>
            <li>
              The score has four parts that add up to 100 points: Bugs and
              security (50), Complexity (20), Duplication (15) and
              Maintainability (15). Each finding is counted in only one part.
            </li>
            <li>
              Every finding has weighted points: critical{" "}
              {method.weights.critical}, warning {method.weights.warning},
              suggestion {method.weights.suggestion}. A finding marked
              potential counts {Math.round(method.potentialFactor * 100)}% of
              that, because it may be a false alarm.
            </li>
            <li>
              A part loses points in proportion to its weighted points per 100
              lines of code. At {method.zeroAtDensity} points per 100 lines the
              part is at zero. Code shorter than {method.minLines} lines is
              measured as {method.minLines} lines.
            </li>
            <li>
              Complexity also loses points when a function is more complex than
              10. Duplication loses 1 point for every 1% of repeated code.
            </li>
            <li>
              Limits: a syntax error caps the score at 20, three or more
              confirmed critical issues cap it at 59, and one confirmed
              critical issue caps it at 79.
            </li>
          </ol>
        </details>
      )}
    </section>
  );
}