const { analyzeCode } = require("../src/services/analysis");
const { code } = require("./helpers/testUtils");

const analyze = (source, fileName = "test.js") =>
  analyzeCode({ code: source, language: "javascript", fileName });

const find = (result, ruleId) => result.findings.find((item) => item.ruleId === ruleId);

describe("static analysis engine", () => {
  test("all three analyzers run and report ok", async () => {
    const result = await analyze(code("export const a = 1;"));

    expect(result.analyzers.map((item) => item.name)).toEqual([
      "eslint",
      "pattern-checks",
      "duplicate-detector",
    ]);
    expect(result.analyzers.every((item) => item.status === "ok")).toBe(true);
    expect(result.findings).toEqual([]);
  });

  describe("finding classification", () => {
    test("undefined variable is a confirmed critical bug on the right line", async () => {
      const result = await analyze(code("export function f() {", "  return missing;", "}"));
      const finding = find(result, "no-undef");

      expect(finding).toMatchObject({
        severity: "critical",
        kind: "confirmed",
        category: "bug",
        line: 2,
        source: "eslint",
      });
      expect(finding.evidence).toContain("missing");
      expect(finding.explanation.length).toBeGreaterThan(10);
    });

    test("unused variable is a confirmed warning (maintainability)", async () => {
      const result = await analyze(
        code("export function f() {", "  const unused = 1;", "  return 2;", "}")
      );

      expect(find(result, "no-unused-vars")).toMatchObject({
        severity: "warning",
        kind: "confirmed",
        category: "maintainability",
      });
    });

    test("eval is a confirmed critical security issue", async () => {
      const result = await analyze(code("export const run = (x) => eval(x);"));

      expect(find(result, "no-eval")).toMatchObject({
        severity: "critical",
        kind: "confirmed",
        category: "security",
      });
    });

    test("a hard-coded secret is only a POTENTIAL issue (it is a heuristic)", async () => {
      const result = await analyze(
        code('const password = "SuperSecret123";', "export { password };")
      );

      expect(find(result, "cs/hardcoded-secret")).toMatchObject({
        kind: "potential",
        category: "security",
        source: "pattern",
      });
    });

    test("SQL string joining, innerHTML and off-by-one loops are potential issues", async () => {
      const result = await analyze(
        code(
          "export function f(db, name, element, html, items) {",
          `  db.run("SELECT * FROM users WHERE name = '" + name + "'");`,
          "  element.innerHTML = html;",
          "  for (let i = 0; i <= items.length; i++) {",
          "    items[i];",
          "  }",
          "}"
        )
      );

      for (const ruleId of [
        "cs/sql-string-concat",
        "cs/dom-inner-html",
        "cs/loop-off-by-one",
      ]) {
        expect(find(result, ruleId)).toMatchObject({ kind: "potential" });
      }
    });

    test("duplicated code is found and is a suggestion when short", async () => {
      const body = [
        "  const lines = [];",
        '  lines.push("Name: " + data.name);',
        '  lines.push("Address: " + data.address);',
        '  lines.push("Phone: " + data.phone);',
        '  lines.push("Email: " + data.email);',
        '  lines.push("Thank you for your business");',
        '  return lines.join("\\n");',
      ];
      const result = await analyze(
        code(
          "export function first(data) {",
          ...body,
          "}",
          "",
          "export function second(data) {",
          ...body,
          "}"
        )
      );

      expect(find(result, "cs/duplicate-code")).toMatchObject({
        kind: "confirmed",
        category: "duplicate",
        severity: "suggestion",
      });
      expect(result.metrics.duplicateBlocks).toBe(1);
      expect(result.metrics.duplicatedLines).toBeGreaterThan(0);
    });

    test("a syntax error is reported as a critical syntax-error finding", async () => {
      const result = await analyze(code("function ("));

      expect(find(result, "syntax-error")).toMatchObject({
        severity: "critical",
        kind: "confirmed",
        category: "syntax",
      });
    });
  });

  describe("results are well formed", () => {
    const messy = code(
      'const password = "SuperSecret123";',
      "export function run(input) {",
      "  let unused = 1;",
      "  eval(input);",
      "  return missing == 1;",
      "}",
      "export { password };"
    );

    test("the summary counts match the findings", async () => {
      const result = await analyze(messy);
      const { summary, findings } = result;

      expect(summary.total).toBe(findings.length);
      expect(summary.critical + summary.warning + summary.suggestion).toBe(summary.total);
      expect(summary.confirmed + summary.potential).toBe(summary.total);
      expect(summary.truncated).toBe(false);
    });

    test("findings are sorted by line number", async () => {
      const result = await analyze(messy);
      const lines = result.findings.map((item) => item.line);

      expect(lines).toEqual([...lines].sort((a, b) => a - b));
    });

    test("every finding has the fields the rest of the app needs", async () => {
      const result = await analyze(messy);

      for (const finding of result.findings) {
        expect(finding.ruleId).toEqual(expect.any(String));
        expect(finding.title).toEqual(expect.any(String));
        expect(finding.explanation).toEqual(expect.any(String));
        expect(finding.fileName).toBe("test.js");
        expect(finding.line).toBeGreaterThanOrEqual(1);
        expect(["critical", "warning", "suggestion"]).toContain(finding.severity);
        expect(["confirmed", "potential"]).toContain(finding.kind);
      }
    });

    test("fingerprints exist and are unique inside one scan", async () => {
      const result = await analyze(messy);
      const prints = result.findings.map((item) => item.fingerprint);

      expect(prints.every((print) => typeof print === "string" && print.length > 0)).toBe(true);
      expect(new Set(prints).size).toBe(prints.length);
    });

    test("fingerprints do not change when code moves down (line independent)", async () => {
      const original = await analyze(messy);
      const shifted = await analyze(`\n\n\n${messy}`);

      expect(shifted.findings.map((item) => item.fingerprint).sort()).toEqual(
        original.findings.map((item) => item.fingerprint).sort()
      );
      expect(shifted.findings[0].line).toBe(original.findings[0].line + 3);
    });
  });

  describe("metrics", () => {
    test("counts functions and finds the highest complexity", async () => {
      const result = await analyze(
        code(
          "export function f(x) {",
          "  if (x > 1) { return 1; }",
          "  if (x > 2) { return 2; }",
          "  if (x > 3) { return 3; }",
          "  return 0;",
          "}",
          "export function g() {",
          "  return 1;",
          "}"
        )
      );

      expect(result.metrics.functionCount).toBe(2);
      expect(result.metrics.maxComplexity).toBe(4);
      expect(result.metrics.linesOfCode).toBeGreaterThan(0);
    });
  });

  describe("safety", () => {
    test("an unsupported language is rejected with status 400", async () => {
      await expect(
        analyzeCode({ code: "print(1)", language: "python", fileName: "a.py" })
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    test("the analyzed code is never executed", async () => {
      await analyze(
        code(
          'globalThis.__cs_executed = true;',
          'process.env.CS_EXECUTED = "yes";',
          "export const a = 1;"
        )
      );

      expect(globalThis.__cs_executed).toBeUndefined();
      expect(process.env.CS_EXECUTED).toBeUndefined();
    });
  });
});