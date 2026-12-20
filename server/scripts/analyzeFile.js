const fs = require("fs");
const path = require("path");
const { analyzeCode } = require("../src/services/analysis");

async function main() {
  const filePath = process.argv[2];

  if (!filePath) {
    console.error("Usage: node scripts/analyzeFile.js <path-to-javascript-file>");
    process.exit(1);
  }

  const fullPath = path.resolve(filePath);
  const code = fs.readFileSync(fullPath, "utf8");

  const result = await analyzeCode({
    code,
    language: "javascript",
    fileName: path.basename(fullPath),
  });

  console.log("\nAnalyzers:");
  console.table(result.analyzers);

  console.log("\nSummary:");
  console.log(result.summary);

  console.log("\nMetrics:");
  console.log(result.metrics);

  console.log("\nFindings:");
  console.table(
    result.findings.map((finding) => ({
      line: finding.line,
      severity: finding.severity,
      kind: finding.kind,
      rule: finding.ruleId,
      title: finding.title,
    }))
  );
}

main().catch((error) => {
  console.error("Analysis failed:", error);
  process.exit(1);
});