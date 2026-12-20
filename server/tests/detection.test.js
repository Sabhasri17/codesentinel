const fs = require("fs");
const path = require("path");
const { analyzeCode } = require("../src/services/analysis");
const { readSample } = require("./helpers/samples");
const { vulnerableCases, correctedCases } = require("./fixtures/detectionCases");

const analyze = (source, fileName = "case.js") =>
  analyzeCode({ code: source, language: "javascript", fileName });

// The real numbers of this run (written to a file at the end)
const summary = {
  generatedAt: null,
  note: "These numbers describe ONLY this small labelled dataset. They are not a general accuracy claim.",
  vulnerable: { cases: 0, expectedRules: 0, detectedRules: 0, missed: [] },
  corrected: {
    cases: 0,
    cleanCases: 0,
    findingsRaised: 0,
    forbiddenRulesFound: [],
  },
  realSamples: {},
};

const VULNERABLE_SAMPLE_RULES = [
  "no-unused-vars",
  "no-undef",
  "no-eval",
  "eqeqeq",
  "max-depth",
  "cs/hardcoded-secret",
  "cs/sql-string-concat",
  "cs/dom-inner-html",
  "cs/loop-off-by-one",
  "cs/duplicate-code",
];

const CORRECTED_SAMPLE_FORBIDDEN = [
  "no-undef",
  "no-eval",
  "cs/hardcoded-secret",
  "cs/sql-string-concat",
  "cs/dom-inner-html",
  "cs/loop-off-by-one",
];

describe("detection on the labelled dataset", () => {
  test.each(vulnerableCases)("detects: $name", async ({ name, code, expected }) => {
    const result = await analyze(code);
    const found = new Set(result.findings.map((item) => item.ruleId));
    const missed = expected.filter((rule) => !found.has(rule));

    summary.vulnerable.cases += 1;
    summary.vulnerable.expectedRules += expected.length;
    summary.vulnerable.detectedRules += expected.length - missed.length;
    missed.forEach((rule) => summary.vulnerable.missed.push({ case: name, rule }));

    expect(missed).toEqual([]);
  });

  test.each(correctedCases)("does not raise: $name", async ({ name, code, forbidden }) => {
    const result = await analyze(code);
    const found = result.findings.map((item) => item.ruleId);
    const wrongly = forbidden.filter((rule) => found.includes(rule));

    summary.corrected.cases += 1;
    summary.corrected.findingsRaised += result.findings.length;
    if (result.findings.length === 0) summary.corrected.cleanCases += 1;
    wrongly.forEach((rule) => summary.corrected.forbiddenRulesFound.push({ case: name, rule }));

    expect(wrongly).toEqual([]);
    expect(
      result.findings.filter((item) => item.severity === "critical" && item.kind === "confirmed")
    ).toEqual([]);
  });

  test("the vulnerable sample file is detected", async () => {
    const result = await analyze(
      readSample("sample-code/vulnerable/sample1.js"),
      "sample1.js"
    );
    const found = new Set(result.findings.map((item) => item.ruleId));
    const missed = VULNERABLE_SAMPLE_RULES.filter((rule) => !found.has(rule));

    summary.realSamples.vulnerable = {
      findings: result.summary.total,
      critical: result.summary.critical,
      expectedRules: VULNERABLE_SAMPLE_RULES.length,
      detectedRules: VULNERABLE_SAMPLE_RULES.length - missed.length,
      missed,
    };

    expect(missed).toEqual([]);
  });

  test("the corrected sample file has none of the vulnerability rules", async () => {
    const result = await analyze(
      readSample("sample-code/corrected/sample1.js"),
      "sample1.js"
    );
    const found = new Set(result.findings.map((item) => item.ruleId));
    const wrongly = CORRECTED_SAMPLE_FORBIDDEN.filter((rule) => found.has(rule));

    summary.realSamples.corrected = {
      findings: result.summary.total,
      critical: result.summary.critical,
      forbiddenRulesFound: wrongly,
    };

    expect(wrongly).toEqual([]);
  });

  afterAll(() => {
    summary.generatedAt = new Date().toISOString();

    const folder = path.join(__dirname, "../test-results");
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(
      path.join(folder, "detection-summary.json"),
      JSON.stringify(summary, null, 2)
    );
  });
});