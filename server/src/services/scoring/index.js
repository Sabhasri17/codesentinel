const {
  SEVERITIES,
  CATEGORIES,
  KINDS,
} = require("../analysis/constants");

// ----- The scoring method (version 1) -----
// Every number below is shown to the user, nothing is hidden.
const SCORE_VERSION = 1;

// Weighted points for one finding
const WEIGHTS = { critical: 5, warning: 2, suggestion: 0.5 };

// A "potential" finding may be a false alarm, so it counts less
const POTENTIAL_FACTOR = 0.5;

// Code shorter than this is measured as if it had this many lines,
// so a tiny snippet is not punished too hard
const MIN_LINES = 50;

// A part reaches zero points at this many weighted points per 100 lines
const ZERO_AT_DENSITY = 50;

// Each finding category belongs to exactly one part of the score
const COMPONENTS = [
  {
    key: "issues",
    label: "Bugs and security",
    max: 50,
    categories: ["bug", "security", "syntax"],
  },
  {
    key: "complexity",
    label: "Complexity",
    max: 20,
    categories: ["complexity"],
  },
  {
    key: "duplication",
    label: "Duplication",
    max: 15,
    categories: ["duplicate"],
  },
  {
    key: "maintainability",
    label: "Maintainability",
    max: 15,
    categories: ["maintainability", "style"],
  },
];

const round1 = (number) => Math.round(number * 10) / 10;
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

function normalizeMetrics(metrics = {}) {
  return {
    linesOfCode: Number(metrics.linesOfCode) || 0,
    maxComplexity: Number(metrics.maxComplexity) || 0,
    averageComplexity: Number(metrics.averageComplexity) || 0,
    duplicatedLines: Number(metrics.duplicatedLines) || 0,
  };
}

function weightedPoints(findings) {
  return findings.reduce((sum, finding) => {
    const weight = WEIGHTS[finding.severity] || 0;
    const factor = finding.kind === "potential" ? POTENTIAL_FACTOR : 1;
    return sum + weight * factor;
  }, 0);
}

function ratingFor(total) {
  if (total >= 90) return "Excellent";
  if (total >= 75) return "Good";
  if (total >= 60) return "Fair";
  if (total >= 40) return "Needs improvement";
  return "Poor";
}

// The lowest cap that applies (or none)
function findCap(findings) {
  const confirmedCritical = findings.filter(
    (finding) => finding.severity === "critical" && finding.kind === "confirmed"
  ).length;

  if (findings.some((finding) => finding.ruleId === "syntax-error")) {
    return {
      limit: 20,
      reason:
        "The code has a syntax error, so it could not be fully analyzed. The score is limited to 20.",
    };
  }
  if (confirmedCritical >= 3) {
    return {
      limit: 59,
      reason: `The code has ${confirmedCritical} confirmed critical issues. The score is limited to 59.`,
    };
  }
  if (confirmedCritical >= 1) {
    return {
      limit: 79,
      reason: `The code has ${plural(confirmedCritical, "confirmed critical issue")}. The score is limited to 79 until it is fixed.`,
    };
  }
  return { limit: 100, reason: null };
}

// Calculates the score for a list of findings and the code metrics
function evaluate(findings, rawMetrics) {
  const metrics = normalizeMetrics(rawMetrics);
  const lines = Math.max(metrics.linesOfCode, MIN_LINES);

  const components = COMPONENTS.map((config) => {
    const group = findings.filter((finding) =>
      config.categories.includes(finding.category)
    );
    const points = weightedPoints(group);
    const density = (points / lines) * 100;

    let penalty = config.max * Math.min(1, density / ZERO_AT_DENSITY);
    let details =
      group.length === 0
        ? "No findings in this area."
        : `${plural(group.length, "finding")}, ${round1(points)} weighted points (${round1(density)} per 100 lines).`;

    if (config.key === "complexity") {
      // Functions above complexity 10, and an average above 5, cost extra
      penalty +=
        Math.max(0, metrics.maxComplexity - 10) +
        2 * Math.max(0, metrics.averageComplexity - 5);

      details += ` Highest function complexity: ${metrics.maxComplexity}, average: ${metrics.averageComplexity}.`;
    }

    if (config.key === "duplication") {
      const percent =
        metrics.linesOfCode > 0
          ? Math.min(100, (metrics.duplicatedLines / metrics.linesOfCode) * 100)
          : 0;

      // 1 point lost for every 1% of duplicated code
      penalty = percent;
      details =
        metrics.duplicatedLines === 0
          ? "No duplicated code found."
          : `${plural(metrics.duplicatedLines, "duplicated line")}, ${round1(percent)}% of the code.`;
    }

    const roundedPenalty = round1(Math.min(config.max, penalty));

    return {
      key: config.key,
      label: config.label,
      max: config.max,
      penalty: roundedPenalty,
      score: round1(config.max - roundedPenalty),
      details,
    };
  });

  const sum = components.reduce((total, part) => total + part.score, 0);
  const beforeCap = Math.round(sum);
  const cap = findCap(findings);
  const total = Math.min(beforeCap, cap.limit);

  return {
    total,
    beforeCap,
    adjustment: total - beforeCap,
    rating: ratingFor(total),
    components,
    cap: {
      applied: total < beforeCap,
      limit: cap.limit,
      reason: cap.reason,
    },
  };
}

// ----- Recommendations -----
// For each group of problems we re-score the code WITHOUT that group.
// The difference is the estimated gain, so the numbers are not guesses.
const GROUPS = [
  {
    key: "critical-confirmed",
    test: (f) => f.severity === "critical" && f.kind === "confirmed",
    title: (count) => `Fix ${plural(count, "confirmed critical issue")}`,
    detail: (items) =>
      `Start here: ${topTitles(items)}. These are certain problems found by the analyzers.`,
  },
  {
    key: "review-potential",
    test: (f) =>
      f.kind === "potential" && ["bug", "security"].includes(f.category),
    title: (count) => `Review ${plural(count, "potential issue")}`,
    detail: (items) =>
      `Pattern checks flagged: ${topTitles(items)}. They may be false alarms, so check each one by hand.`,
  },
  {
    key: "other-bugs",
    test: (f) =>
      f.kind === "confirmed" &&
      f.severity !== "critical" &&
      ["bug", "security", "syntax"].includes(f.category),
    title: (count) => `Fix ${plural(count, "other bug or security warning")}`,
    detail: (items) => `For example: ${topTitles(items)}.`,
  },
  {
    key: "complexity",
    test: (f) => f.category === "complexity",
    metricsAfter: { maxComplexity: 0, averageComplexity: 0 },
    metricsMatter: (m) => m.maxComplexity > 10 || m.averageComplexity > 5,
    title: () => "Simplify complex code",
    detail: (items, m) =>
      `The most complex function has a complexity of ${m.maxComplexity}. Split big functions into smaller ones.${
        items.length ? ` Found: ${topTitles(items)}.` : ""
      }`,
  },
  {
    key: "duplication",
    test: (f) => f.category === "duplicate",
    metricsAfter: { duplicatedLines: 0 },
    metricsMatter: (m) => m.duplicatedLines > 0,
    title: () => "Remove duplicated code",
    detail: (items, m) =>
      `${plural(m.duplicatedLines, "line")} of code repeat. Move the shared code into one function.`,
  },
  {
    key: "cleanup",
    test: (f) => ["maintainability", "style"].includes(f.category),
    title: (count) =>
      `Clean up ${plural(count, "unused code or style issue")}`,
    detail: (items) => `For example: ${topTitles(items)}.`,
  },
];

// The most common finding titles, for example "Unused variable (3), Use of var (1)"
function topTitles(items, limit = 3) {
  const counts = new Map();

  for (const item of items) {
    const title = item.title || item.ruleId || "Issue";
    counts.set(title, (counts.get(title) || 0) + 1);
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([title, count]) => (count > 1 ? `${title} (${count})` : title))
    .join(", ");
}

function buildRecommendations(findings, rawMetrics, currentTotal) {
  const metrics = normalizeMetrics(rawMetrics);
  const recommendations = [];

  for (const group of GROUPS) {
    const inGroup = findings.filter(group.test);
    const remaining = findings.filter((finding) => !group.test(finding));
    const matters = group.metricsMatter ? group.metricsMatter(metrics) : false;

    if (inGroup.length === 0 && !matters) continue;

    const after = evaluate(remaining, { ...metrics, ...group.metricsAfter }).total;

    recommendations.push({
      key: group.key,
      title: group.title(inGroup.length, metrics),
      detail: group.detail(inGroup, metrics),
      gain: Math.max(0, after - currentTotal),
      count: inGroup.length,
    });
  }

  return recommendations
    .sort((a, b) => b.gain - a.gain || b.count - a.count)
    .slice(0, 5);
}

// ----- Issue distribution -----
function buildDistribution(findings) {
  const count = (field, values) =>
    Object.fromEntries(
      values.map((value) => [
        value,
        findings.filter((finding) => finding[field] === value).length,
      ])
    );

  return {
    severity: count("severity", SEVERITIES),
    category: count("category", CATEGORIES),
    kind: count("kind", KINDS),
  };
}

// findings: each needs severity, kind, category, ruleId (and title if available)
// metrics: linesOfCode, maxComplexity, averageComplexity, duplicatedLines
function calculateScore({ findings = [], metrics = {} }) {
  const result = evaluate(findings, metrics);

  return {
    ...result,
    version: SCORE_VERSION,
    method: {
      weights: { ...WEIGHTS },
      potentialFactor: POTENTIAL_FACTOR,
      minLines: MIN_LINES,
      zeroAtDensity: ZERO_AT_DENSITY,
    },
    distribution: buildDistribution(findings),
    recommendations: buildRecommendations(findings, metrics, result.total),
  };
}

module.exports = { calculateScore };