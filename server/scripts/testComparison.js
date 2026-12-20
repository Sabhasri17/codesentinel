const { analyzeCode } = require("../src/services/analysis");
const { compareFindings } = require("../src/services/comparison");

let failed = 0;

function check(name, condition) {
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}`);
  if (!condition) failed++;
}

async function analyze(code) {
  const result = await analyzeCode({
    code,
    language: "javascript",
    fileName: "test.js",
  });
  return result.findings;
}

async function main() {
  // ----- A fix: the eval and the unused variable are removed -----
  const before = await analyze(
    "const unused = 1;\nfunction run(input) {\n  return eval(input);\n}\nexport { run };\n"
  );
  const after = await analyze(
    "function run(input) {\n  return JSON.parse(input);\n}\nexport { run };\n"
  );

  const fixed = compareFindings(before, after);

  check("the earlier code has findings", before.length > 0);
  check(
    "removing eval() shows it as resolved",
    fixed.resolved.some((item) => item.ruleId === "no-eval")
  );
  check(
    "removing the unused variable shows it as resolved",
    fixed.resolved.some((item) => item.ruleId === "no-unused-vars")
  );
  check("a clean fix introduces nothing new", fixed.introduced.length === 0);
  check("verdict is improved", fixed.verdict === "improved");
  check(
    "resolved + remaining equals the earlier total",
    fixed.counts.resolved + fixed.counts.remaining === fixed.counts.previousTotal
  );
  check(
    "remaining + new equals the current total",
    fixed.counts.remaining + fixed.counts.introduced === fixed.counts.currentTotal
  );

  // ----- Code that gets worse -----
  const clean = await analyze("export function add(a, b) {\n  return a + b;\n}\n");
  const worse = await analyze(
    "export function add(a, b) {\n  return eval(a + b);\n}\n"
  );

  const broken = compareFindings(clean, worse);

  check("clean code has no findings", clean.length === 0);
  check(
    "a new eval() shows up as a new issue",
    broken.introduced.some((item) => item.ruleId === "no-eval")
  );
  check("verdict is worse", broken.verdict === "worse");

  // ----- Same code, shifted down by two lines -----
  const original = "function run(input) {\n  return eval(input);\n}\nexport { run };\n";
  const first = await analyze(original);
  const shifted = await analyze(`\n\n${original}`);

  const moved = compareFindings(first, shifted);

  check("moving code down does not create new issues", moved.introduced.length === 0);
  check("moving code down does not resolve issues", moved.resolved.length === 0);
  check(
    "the issue is remembered with its old line number",
    moved.remaining.length > 0 &&
      moved.remaining.every((item) => item.line === item.previousLine + 2)
  );

  // ----- Same code twice -----
  const same = compareFindings(first, first);
  check("identical code gives verdict unchanged", same.verdict === "unchanged");

  console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) failed.`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("Test crashed:", error);
  process.exit(1);
});