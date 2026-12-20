const { calculateScore } = require("../src/services/scoring");
const { analyzeCode } = require("../src/services/analysis");
const { readSample } = require("./helpers/samples");

const finding = (severity, kind, category, ruleId = "test-rule") => ({
  severity,
  kind,
  category,
  ruleId,
  title: "Test finding",
});

const many = (count, ...args) => Array.from({ length: count }, () => finding(...args));

const baseMetrics = {
  linesOfCode: 100,
  maxComplexity: 2,
  averageComplexity: 1,
  duplicatedLines: 0,
};

const score = (findings, metrics = {}) =>
  calculateScore({ findings, metrics: { ...baseMetrics, ...metrics } });

describe("quality score calculation", () => {
  test("no findings gives 100 and an Excellent rating", () => {
    const result = score([]);

    expect(result.total).toBe(100);
    expect(result.rating).toBe("Excellent");
    expect(result.cap.applied).toBe(false);
  });

  test("the worked example: 1 warning in 100 lines gives 98", () => {
    expect(score([finding("warning", "confirmed", "bug")]).total).toBe(98);
  });

  test("more findings give a lower score", () => {
    const one = score(many(1, "warning", "confirmed", "bug")).total;
    const five = score(many(5, "warning", "confirmed", "bug")).total;

    expect(five).toBeLessThan(one);
    expect(one).toBeLessThan(100);
  });

  test("critical costs more than warning, warning costs more than suggestion", () => {
    const critical = score([finding("critical", "potential", "bug")]).total;
    const warning = score([finding("warning", "potential", "bug")]).total;
    const suggestion = score([finding("suggestion", "potential", "bug")]).total;

    expect(critical).toBeLessThan(warning);
    expect(warning).toBeLessThan(suggestion);
  });

  test("a potential finding costs less than a confirmed one", () => {
    const confirmed = score([finding("warning", "confirmed", "bug")]).total;
    const potential = score([finding("warning", "potential", "bug")]).total;

    expect(potential).toBeGreaterThan(confirmed);
  });

  test("short code is measured as at least 50 lines", () => {
    const tiny = score([finding("warning", "confirmed", "bug")], { linesOfCode: 5 }).total;
    const fifty = score([finding("warning", "confirmed", "bug")], { linesOfCode: 50 }).total;

    expect(tiny).toBe(fifty);
  });

  describe("limits (caps)", () => {
    test("one confirmed critical issue caps the score at 79", () => {
      expect(score([finding("critical", "confirmed", "security")]).total).toBeLessThanOrEqual(79);
    });

    test("three confirmed critical issues cap the score at 59", () => {
      expect(score(many(3, "critical", "confirmed", "security")).total).toBeLessThanOrEqual(59);
    });

    test("a syntax error caps the score at 20", () => {
      const result = score([finding("critical", "confirmed", "syntax", "syntax-error")]);

      expect(result.total).toBeLessThanOrEqual(20);
      expect(result.cap.applied).toBe(true);
      expect(result.cap.reason).toMatch(/syntax error/i);
    });

    test("a potential critical issue does NOT trigger the cap", () => {
      const result = score([finding("critical", "potential", "security")]);

      expect(result.cap.applied).toBe(false);
    });
  });

  test("the score always stays between 0 and 100", () => {
    const result = score(many(300, "critical", "confirmed", "bug"), {
      maxComplexity: 80,
      averageComplexity: 40,
      duplicatedLines: 500,
    });

    expect(result.total).toBeGreaterThanOrEqual(0);
    expect(result.total).toBeLessThanOrEqual(100);
  });

  test("10% duplicated code costs 10 points", () => {
    expect(score([], { duplicatedLines: 10 }).total).toBe(90);
  });

  test("complexity above 10 lowers the score", () => {
    expect(score([], { maxComplexity: 15 }).total).toBeLessThan(100);
  });

  test("there are four parts that add up to a maximum of 100", () => {
    const result = score([]);

    expect(result.components).toHaveLength(4);
    expect(result.components.reduce((sum, part) => sum + part.max, 0)).toBe(100);
  });

  test("the parts add up to the total (plus the cap adjustment)", () => {
    const result = score([finding("critical", "confirmed", "security")]);
    const parts = result.components.reduce((sum, part) => sum + part.score, 0);

    expect(Math.abs(parts + result.adjustment - result.total)).toBeLessThanOrEqual(0.51);
  });

  test("the method is exposed so the screen can explain it", () => {
    const result = score([]);

    expect(result.version).toBe(1);
    expect(result.method.weights).toEqual({ critical: 5, warning: 2, suggestion: 0.5 });
    expect(result.method.potentialFactor).toBe(0.5);
  });

  test("the distribution counts findings by severity, category and kind", () => {
    const result = score([
      finding("critical", "confirmed", "security"),
      finding("warning", "potential", "bug"),
      finding("warning", "confirmed", "bug"),
    ]);

    expect(result.distribution.severity).toMatchObject({ critical: 1, warning: 2, suggestion: 0 });
    expect(result.distribution.category).toMatchObject({ security: 1, bug: 2 });
    expect(result.distribution.kind).toMatchObject({ confirmed: 2, potential: 1 });
  });

  describe("recommendations", () => {
    test("the first recommendation is the confirmed critical issue, with a real gain", () => {
      const result = score([
        finding("critical", "confirmed", "security"),
        finding("suggestion", "confirmed", "style"),
      ]);

      expect(result.recommendations[0].key).toBe("critical-confirmed");
      expect(result.recommendations[0].gain).toBeGreaterThan(0);
    });

    test("recommendations are sorted by gain, highest first, at most 5", () => {
      const result = score([
        finding("critical", "confirmed", "security"),
        finding("warning", "confirmed", "bug"),
        finding("suggestion", "confirmed", "style"),
      ]);
      const gains = result.recommendations.map((item) => item.gain);

      expect(gains).toEqual([...gains].sort((a, b) => b - a));
      expect(result.recommendations.length).toBeLessThanOrEqual(5);
    });

    test("clean code has no recommendations", () => {
      expect(score([]).recommendations).toEqual([]);
    });
  });

  describe("real sample files", () => {
    const run = async (relativePath) => {
      const result = await analyzeCode({
        code: readSample(relativePath),
        language: "javascript",
        fileName: "sample1.js",
      });
      return calculateScore(result);
    };

    test("the vulnerable sample is limited to 79 or less", async () => {
      expect((await run("sample-code/vulnerable/sample1.js")).total).toBeLessThanOrEqual(79);
    });

    test("the corrected sample scores higher than the vulnerable sample", async () => {
      const vulnerable = await run("sample-code/vulnerable/sample1.js");
      const corrected = await run("sample-code/corrected/sample1.js");

      expect(corrected.total).toBeGreaterThan(vulnerable.total);
    });
  });
});