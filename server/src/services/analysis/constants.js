// Shared limits and allowed values for the analysis engine,
// the validators and the database models.
module.exports = {
  MAX_CODE_LENGTH: 200000, // characters (about 200 KB)
  MAX_FINDINGS: 500, // findings stored per scan

  SEVERITIES: ["critical", "warning", "suggestion"],
  KINDS: ["confirmed", "potential"],
  CATEGORIES: [
    "bug",
    "security",
    "syntax",
    "complexity",
    "maintainability",
    "style",
    "duplicate",
  ],
  SOURCES: ["eslint", "pattern", "duplicate"],
};