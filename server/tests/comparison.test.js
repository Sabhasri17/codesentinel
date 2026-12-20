const { analyzeCode } = require("../src/services/analysis");
const { compareFindings, buildComparison } = require("../src/services/comparison");
const { code } = require("./helpers/testUtils");

const analyze = async (source) =>
  (await analyzeCode({ code: source, language: "javascript", fileName: "test.js" })).findings;

const item = (print, extra = {}) => ({
  _id: print,
  fingerprint: print,
  ruleId: "rule",
  title: "Title",
  severity: "warning",
  kind: "confirmed",
  category: "bug",
  line: 1,
  evidence: "x",
  ...extra,
});

describe("fix verification (comparing two scans)", () => {
  describe("with made-up findings", () => {
    test("splits findings into resolved, remaining and new", () => {
      const result = compareFindings(
        [item("a"), item("b")],
        [item("b"), item("c")]
      );

      expect(result.resolved.map((x) => x.id)).toEqual(["a"]);
      expect(result.remaining.map((x) => x.id)).toEqual(["b"]);
      expect(result.introduced.map((x) => x.id)).toEqual(["c"]);
      expect(result.counts).toEqual({
        previousTotal: 2,
        currentTotal: 2,
        resolved: 1,
        remaining: 1,
        introduced: 1,
      });
    });

    test("verdicts", () => {
      expect(compareFindings([item("a")], []).verdict).toBe("improved");
      expect(compareFindings([], [item("a")]).verdict).toBe("worse");
      expect(compareFindings([item("a")], [item("b")]).verdict).toBe("mixed");
      expect(compareFindings([item("a")], [item("a")]).verdict).toBe("unchanged");
      expect(compareFindings([], []).verdict).toBe("unchanged");
    });

    test("lists are sorted with critical first", () => {
      const result = compareFindings(
        [
          item("w", { severity: "warning", line: 1 }),
          item("c", { severity: "critical", line: 9 }),
          item("s", { severity: "suggestion", line: 2 }),
        ],
        []
      );

      expect(result.resolved.map((x) => x.severity)).toEqual([
        "critical",
        "warning",
        "suggestion",
      ]);
    });

    test("remaining issues remember their old line number", () => {
      const result = compareFindings([item("a", { line: 3 })], [item("a", { line: 8 })]);

      expect(result.remaining[0]).toMatchObject({ line: 8, previousLine: 3 });
    });

    test("buildComparison adds the score change and describes both scans", () => {
      const scan = (score, version) => ({
        _id: `scan${version}`,
        fileName: "a.js",
        version,
        createdAt: new Date(),
        score: { total: score, rating: "Good" },
        summary: { total: 1, critical: 0 },
      });

      const result = buildComparison(scan(60, 1), scan(75, 2), [item("a")], []);

      expect(result.scoreChange).toBe(15);
      expect(result.from).toMatchObject({ version: 1, score: 60 });
      expect(result.to).toMatchObject({ version: 2, score: 75 });
      expect(result.verdict).toBe("improved");
    });

    test("the score change is null when a scan has no score", () => {
      const old = { _id: "x", fileName: "a.js", createdAt: new Date(), summary: {} };
      const fresh = { ...old, score: { total: 80, rating: "Good" } };

      expect(buildComparison(old, fresh, [], []).scoreChange).toBeNull();
      expect(buildComparison(old, fresh, [], []).from.version).toBe(1);
    });
  });

  describe("with real analyzer results", () => {
    test("removing eval() and an unused variable shows both as resolved", async () => {
      const before = await analyze(
        code("const unused = 1;", "export function run(input) {", "  return eval(input);", "}")
      );
      const after = await analyze(
        code("export function run(input) {", "  return JSON.parse(input);", "}")
      );
      const result = compareFindings(before, after);

      expect(before.length).toBeGreaterThan(0);
      expect(result.resolved.map((x) => x.ruleId)).toEqual(
        expect.arrayContaining(["no-eval", "no-unused-vars"])
      );
      expect(result.introduced).toEqual([]);
      expect(result.verdict).toBe("improved");
    });

    test("adding eval() to clean code shows a new issue", async () => {
      const before = await analyze(code("export function add(a, b) {", "  return a + b;", "}"));
      const after = await analyze(code("export function add(a, b) {", "  return eval(a + b);", "}"));
      const result = compareFindings(before, after);

      expect(before).toEqual([]);
      expect(result.introduced.map((x) => x.ruleId)).toContain("no-eval");
      expect(result.verdict).toBe("worse");
    });

    test("moving code down does not create new or resolved issues", async () => {
      const original = code("export function run(input) {", "  return eval(input);", "}");
      const first = await analyze(original);
      const shifted = await analyze(`\n\n${original}`);
      const result = compareFindings(first, shifted);

      expect(result.introduced).toEqual([]);
      expect(result.resolved).toEqual([]);
      expect(result.remaining.length).toBe(first.length);
      expect(result.remaining.every((x) => x.line === x.previousLine + 2)).toBe(true);
    });

    test("the same code twice is unchanged", async () => {
      const findings = await analyze(code("export const f = (x) => eval(x);"));

      expect(compareFindings(findings, findings).verdict).toBe("unchanged");
    });

    test("the counts always add up", async () => {
      const before = await analyze(
        code("const a = 1;", "export function f(x) {", "  return x == 1;", "}")
      );
      const after = await analyze(
        code("export function f(x) {", "  return x == 1;", "}", "export const g = (y) => eval(y);")
      );
      const { counts } = compareFindings(before, after);

      expect(counts.resolved + counts.remaining).toBe(counts.previousTotal);
      expect(counts.remaining + counts.introduced).toBe(counts.currentTotal);
    });
  });
});