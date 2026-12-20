const crypto = require("crypto");
const AppError = require("../../utils/AppError");
const { MAX_FINDINGS } = require("./constants");
const { getRuleInfo } = require("./ruleCatalog");
const eslintAdapter = require("./adapters/eslintAdapter");
const patternAdapter = require("./adapters/patternAdapter");
const duplicateAdapter = require("./adapters/duplicateAdapter");

// Which analyzers run for which language.
// To support a new language later, add a line here.
const ADAPTERS_BY_LANGUAGE = {
  javascript: [eslintAdapter, patternAdapter, duplicateAdapter],
};

const SEVERITY_ORDER = { critical: 0, warning: 1, suggestion: 2 };

function getSupportedLanguages() {
  return Object.keys(ADAPTERS_BY_LANGUAGE);
}

function splitLines(code) {
  return code.split(/\r\n|\r|\n/);
}

function baseMetrics(lines) {
  const linesOfCode = lines.filter((line) => {
    const text = line.trim();
    return (
      text &&
      !text.startsWith("//") &&
      !text.startsWith("/*") &&
      !text.startsWith("*")
    );
  }).length;

  return {
    totalLines: lines.length,
    linesOfCode,
    functionCount: 0,
    maxComplexity: 0,
    averageComplexity: 0,
    duplicateBlocks: 0,
    duplicatedLines: 0,
  };
}

// A stable ID for a finding that does NOT depend on the line number.
// Phase 7 uses it to tell "same issue" from "new issue" after a fix.
function makeFingerprint(ruleId, evidence, counters) {
  const base = `${ruleId}|${evidence.split("\n")[0].trim()}`;
  const count = (counters.get(base) || 0) + 1;
  counters.set(base, count);

  return crypto
    .createHash("sha1")
    .update(`${base}|${count}`)
    .digest("hex")
    .slice(0, 16);
}

function buildFinding(raw, lines, fileName) {
  const info = getRuleInfo(raw.ruleId);
  const line = raw.line || 1;
  const column = raw.column || 1;

  let evidence = raw.evidence || (lines[line - 1] || "").trim();
  if (evidence.length > 500) {
    evidence = `${evidence.slice(0, 500)}...`;
  }

  return {
    ruleId: raw.ruleId,
    source: raw.source,
    title: info.title,
    message: String(raw.message || info.title).slice(0, 1000),
    explanation: info.explanation,
    severity: raw.severity || info.severity,
    kind: info.kind,
    category: info.category,
    fileName,
    line,
    column,
    endLine: raw.endLine || line,
    endColumn: raw.endColumn || column,
    evidence,
  };
}

async function analyzeCode({ code, language, fileName }) {
  const adapters = ADAPTERS_BY_LANGUAGE[language];

  if (!adapters) {
    throw new AppError(`Language "${language}" is not supported yet.`, 400);
  }

  const lines = splitLines(code);
  const rawFindings = [];
  const analyzers = [];
  const metrics = baseMetrics(lines);

  // Run every analyzer. If one fails, the others still give results.
  for (const adapter of adapters) {
    try {
      const result = await adapter.run({ code, lines, language });
      rawFindings.push(...result.findings);
      Object.assign(metrics, result.metrics || {});
      analyzers.push({
        name: adapter.name,
        version: adapter.version,
        status: "ok",
      });
    } catch (error) {
      console.error(`Analyzer "${adapter.name}" failed:`, error);
      analyzers.push({
        name: adapter.name,
        version: adapter.version,
        status: "failed",
        error: String(error.message).slice(0, 200),
      });
    }
  }

  if (analyzers.every((analyzer) => analyzer.status === "failed")) {
    throw new AppError("The analysis could not be completed. Please try again.", 500);
  }

  // Turn raw results into final findings, sorted by position
  const sorted = rawFindings
    .map((raw) => buildFinding(raw, lines, fileName))
    .sort(
      (a, b) =>
        a.line - b.line ||
        a.column - b.column ||
        SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
    );

  const truncated = sorted.length > MAX_FINDINGS;
  const findings = sorted.slice(0, MAX_FINDINGS);

  const counters = new Map();
  for (const finding of findings) {
    finding.fingerprint = makeFingerprint(
      finding.ruleId,
      finding.evidence,
      counters
    );
  }

  const summary = {
    total: findings.length,
    critical: findings.filter((f) => f.severity === "critical").length,
    warning: findings.filter((f) => f.severity === "warning").length,
    suggestion: findings.filter((f) => f.severity === "suggestion").length,
    confirmed: findings.filter((f) => f.kind === "confirmed").length,
    potential: findings.filter((f) => f.kind === "potential").length,
    truncated,
  };

  return { findings, summary, metrics, analyzers };
}

module.exports = { analyzeCode, getSupportedLanguages };