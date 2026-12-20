// Simple line-by-line checks for problems ESLint does not report.
// These are heuristics, so every result is labelled "potential".
const PATTERNS = [
  {
    ruleId: "cs/hardcoded-secret",
    message:
      "A string that looks like a hard-coded password, key or token was found.",
    regex:
      /(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key)\w*\s*[:=]\s*(["'`])[^"'`\s]{6,}\2/i,
  },
  {
    ruleId: "cs/sql-string-concat",
    message: "An SQL query is built by joining text with a variable.",
    regex:
      /\b(?:select\b[^;\n]*\bfrom|insert\s+into|delete\s+from|update\s+\w+\s+set)\b[^;\n]*["'`]\s*\+\s*[\w$.]+/i,
  },
  {
    ruleId: "cs/sql-string-concat",
    message: "An SQL query is built with a template string that inserts a variable.",
    regex:
      /\b(?:select\b[^`\n]*\bfrom|insert\s+into|delete\s+from|update\s+\w+\s+set)\b[^`\n]*\$\{/i,
  },
  {
    ruleId: "cs/dom-inner-html",
    message: "A value is assigned to innerHTML.",
    regex: /\.innerHTML\s*\+?=(?!=)/,
  },
  {
    ruleId: "cs/document-write",
    message: "document.write is used.",
    regex: /\bdocument\.write(?:ln)?\s*\(/,
  },
  {
    ruleId: "cs/loop-off-by-one",
    message: "The loop condition uses <= with .length, so the last pass reads past the end.",
    regex: /\bfor\s*\([^;]*;\s*[\w$]+\s*<=\s*[\w$.]+\.length\s*;/,
  },
];

function isCommentLine(trimmed) {
  return (
    trimmed.startsWith("//") ||
    trimmed.startsWith("/*") ||
    trimmed.startsWith("*")
  );
}

module.exports = {
  name: "pattern-checks",
  version: "1.0.0",

  async run({ lines }) {
    const findings = [];

    lines.forEach((text, index) => {
      const trimmed = text.trim();
      if (!trimmed || isCommentLine(trimmed)) return;

      const reportedOnThisLine = new Set();

      for (const pattern of PATTERNS) {
        if (reportedOnThisLine.has(pattern.ruleId)) continue;

        const match = pattern.regex.exec(text);
        if (!match) continue;

        reportedOnThisLine.add(pattern.ruleId);

        findings.push({
          ruleId: pattern.ruleId,
          source: "pattern",
          message: pattern.message,
          line: index + 1,
          column: match.index + 1,
          endLine: index + 1,
          endColumn: match.index + match[0].length + 1,
        });
      }
    });

    return { findings, metrics: {} };
  },
};