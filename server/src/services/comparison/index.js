// Compares the findings of two scans.
// Findings are matched by "fingerprint" (rule + the text of the flagged line),
// NOT by line number, so adding lines above an issue does not make it "new".

const SEVERITY_ORDER = { critical: 0, warning: 1, suggestion: 2 };

// Only the fields the screen needs
function slim(finding, extra = {}) {
  return {
    id: finding._id || null,
    ruleId: finding.ruleId,
    title: finding.title,
    severity: finding.severity,
    kind: finding.kind,
    category: finding.category,
    line: finding.line,
    evidence: finding.evidence || "",
    ...extra,
  };
}

const bySeverityThenLine = (a, b) =>
  SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.line - b.line;

function getVerdict(resolved, introduced) {
  if (resolved > 0 && introduced === 0) return "improved";
  if (resolved === 0 && introduced > 0) return "worse";
  if (resolved > 0 && introduced > 0) return "mixed";
  return "unchanged";
}

function compareFindings(previous, current) {
  const previousByPrint = new Map(
    previous.map((finding) => [finding.fingerprint, finding])
  );
  const currentByPrint = new Map(
    current.map((finding) => [finding.fingerprint, finding])
  );

  // In the earlier scan, but gone now
  const resolved = previous
    .filter((finding) => !currentByPrint.has(finding.fingerprint))
    .map((finding) => slim(finding))
    .sort(bySeverityThenLine);

  // In both scans (we also keep the old line number)
  const remaining = current
    .filter((finding) => previousByPrint.has(finding.fingerprint))
    .map((finding) =>
      slim(finding, {
        previousLine: previousByPrint.get(finding.fingerprint).line,
      })
    )
    .sort(bySeverityThenLine);

  // Only in the new scan
  const introduced = current
    .filter((finding) => !previousByPrint.has(finding.fingerprint))
    .map((finding) => slim(finding))
    .sort(bySeverityThenLine);

  return {
    verdict: getVerdict(resolved.length, introduced.length),
    counts: {
      previousTotal: previous.length,
      currentTotal: current.length,
      resolved: resolved.length,
      remaining: remaining.length,
      introduced: introduced.length,
    },
    resolved,
    remaining,
    introduced,
  };
}

function describeScan(scan) {
  return {
    id: scan._id,
    fileName: scan.fileName,
    version: scan.version || 1,
    createdAt: scan.createdAt,
    score: scan.score?.total ?? null,
    rating: scan.score?.rating ?? null,
    issues: scan.summary?.total ?? 0,
    critical: scan.summary?.critical ?? 0,
  };
}

function buildComparison(fromScan, toScan, fromFindings, toFindings) {
  const from = describeScan(fromScan);
  const to = describeScan(toScan);

  return {
    from,
    to,
    scoreChange:
      from.score !== null && to.score !== null ? to.score - from.score : null,
    ...compareFindings(fromFindings, toFindings),
  };
}

module.exports = { compareFindings, buildComparison };