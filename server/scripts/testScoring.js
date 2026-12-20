const fs = require("fs");
const path = require("path");
const { analyzeCode } = require("../src/services/analysis");
const { calculateScore } = require("../src/services/scoring");

let failed = 0;

function check(name, condition) {
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}`);
  if (!condition) failed++;
}

const finding = (severity, kind, category, ruleId = "test-rule") => ({
  severity,
  kind,
  category,
  ruleId,
  title: "Test finding",
});

const metrics = {
  linesOfCode: 100,
  maxComplexity: 2,
  averageComplexity: 1,
  duplicatedLines: 0,
};

function many(count, ...args) {
  return Array.from({ length: count }, () => finding(...args));
}

async function analyzeSample(relativePath) {
  const fullPath = path.join(__dirname, "../..", relativePath);
  const code = fs.readFileSync(fullPath, "utf8");
  const result = await analyzeCode({
    code,
    language: "javascript",
    fileName: path.basename(fullPath),
  });
  return { result, score: calculateScore(result) };
}

async function main() {
  // ----- Rules with made-up findings -----
  check("no findings gives 100", calculateScore({ findings: [], metrics }).total === 100);

  const one = calculateScore({
    findings: [finding("warning", "confirmed", "bug")],
    metrics,
  });
  check("1 warning in 100 lines gives 98 (the worked example)", one.total === 98);

  const five = calculateScore({
    findings: many(5, "warning", "confirmed", "bug"),
    metrics,
  });
  check("more findings give a lower score", five.total < one.total && one.total < 100);

  const confirmed = calculateScore({
    findings: [finding("warning", "confirmed", "bug")],
    metrics,
  });
  const potential = calculateScore({
    findings: [finding("warning", "potential", "bug")],
    metrics,
  });
  check("a potential finding costs less than a confirmed one", potential.total > confirmed.total);

  const oneCritical = calculateScore({
    findings: [finding("critical", "confirmed", "security")],
    metrics,
  });
  check("1 confirmed critical caps the score at 79", oneCritical.total <= 79);

  const threeCritical = calculateScore({
    findings: many(3, "critical", "confirmed", "security"),
    metrics,
  });
  check("3 confirmed critical cap the score at 59", threeCritical.total <= 59);

  const syntax = calculateScore({
    findings: [finding("critical", "confirmed", "syntax", "syntax-error")],
    metrics,
  });
  check("a syntax error caps the score at 20", syntax.total <= 20);

  const huge = calculateScore({
    findings: many(300, "critical", "confirmed", "bug"),
    metrics: { ...metrics, maxComplexity: 80, averageComplexity: 40, duplicatedLines: 100 },
  });
  check("the score always stays between 0 and 100", huge.total >= 0 && huge.total <= 100);

  const duplicated = calculateScore({
    findings: [],
    metrics: { ...metrics, duplicatedLines: 10 },
  });
  check("10% duplicated code costs 10 points", duplicated.total === 90);

  const complex = calculateScore({
    findings: [],
    metrics: { ...metrics, maxComplexity: 15 },
  });
  check("complexity above 10 lowers the score", complex.total < 100);

  const parts = oneCritical.components.reduce((sum, part) => sum + part.score, 0);
  check(
    "the parts add up to the total (plus the cap adjustment)",
    Math.abs(parts + oneCritical.adjustment - oneCritical.total) <= 0.51
  );

  check(
    "the first recommendation is the confirmed critical issue and shows a gain",
    oneCritical.recommendations[0]?.key === "critical-confirmed" &&
      oneCritical.recommendations[0].gain > 0
  );

  // ----- Real sample files -----
  const vulnerable = await analyzeSample("sample-code/vulnerable/sample1.js");
  const corrected = await analyzeSample("sample-code/corrected/sample1.js");

  console.log(
    `\nvulnerable/sample1.js: ${vulnerable.score.total} / 100 (${vulnerable.score.rating}), ${vulnerable.result.findings.length} findings`
  );
  console.log(
    `corrected/sample1.js:  ${corrected.score.total} / 100 (${corrected.score.rating}), ${corrected.result.findings.length} findings\n`
  );

  check("vulnerable sample is capped at 79 or less", vulnerable.score.total <= 79);
  check(
    "corrected sample scores higher than the vulnerable sample",
    corrected.score.total > vulnerable.score.total
  );
  check(
    "corrected sample has no confirmed critical issue",
    !corrected.result.findings.some(
      (item) => item.severity === "critical" && item.kind === "confirmed"
    )
  );
  check("corrected sample scores 85 or more", corrected.score.total >= 85);

  console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) failed.`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("Test crashed:", error);
  process.exit(1);
});