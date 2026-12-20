const request = require("supertest");
const app = require("../src/app");
const Finding = require("../src/models/Finding");
const Scan = require("../src/models/Scan");
const {
  buildReportData,
  renderHtml,
  renderMarkdown,
  reportFileName,
} = require("../src/services/reports");
const { connectTestDatabase, clearDatabase, closeDatabase } = require("./helpers/database");
const { registerUser, auth, createScan, code } = require("./helpers/testUtils");

// A line that carries an HTML attack inside a "secret", plus an eval() problem
const SOURCE = code(
  'const password = "<script>alert(1)</script>";',
  "export function run(input) {",
  "  return eval(input);",
  "}",
  "export { password };"
);

let user;
let other;
let scan;
let findings;

const report = (id, query = "", token = user.token) =>
  request(app).get(`/api/scans/${id}/report${query}`).set(auth(token));

beforeAll(async () => {
  await connectTestDatabase();
  await clearDatabase();
  user = await registerUser(app);
  other = await registerUser(app);

  const created = (await createScan(app, user.token, SOURCE, "report.js")).body;
  scan = created.scan;
  findings = created.findings;
});

afterAll(async () => {
  await clearDatabase();
  await closeDatabase();
});

describe("downloadable report (API)", () => {
  test("a token is needed (401)", async () => {
    const response = await request(app).get(`/api/scans/${scan._id}/report`);

    expect(response.status).toBe(401);
  });

  test("another user cannot download the report (404)", async () => {
    const response = await report(scan._id, "", other.token);

    expect(response.status).toBe(404);
  });

    test("an invalid id or format is rejected (400)", async () => {
    expect((await report("not-an-id")).status).toBe(400);
    expect((await report(scan._id, "?format=pdf")).status).toBe(400);
    expect((await report(scan._id, "?format=")).status).toBe(400);
  });

  test("an operator in the format cannot change anything", async () => {
    // Express 5 reads "format[$ne]" as a plain key, so it is never an object or an operator.
    // The report is simply made in the default format (HTML).
    const response = await report(scan._id, "?format[$ne]=md");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/text\/html/);
  });
  test("the HTML report is a download with safe headers", async () => {
    const response = await report(scan._id);

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/text\/html/);
    expect(response.headers["content-disposition"]).toBe(
      'attachment; filename="codesentinel-report-report-v1.html"'
    );
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["content-security-policy"]).toBe(
      "default-src 'none'; style-src 'unsafe-inline'"
    );
    expect(response.headers["cache-control"]).toBe("no-store");
  });

  test("the Markdown report is a download too", async () => {
    const response = await report(scan._id, "?format=md");

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toMatch(/text\/markdown/);
    expect(response.headers["content-disposition"]).toBe(
      'attachment; filename="codesentinel-report-report-v1.md"'
    );
    expect(response.text.startsWith("# CodeSentinel analysis report")).toBe(true);
  });

  test("the HTML report has the score, the findings, the recommendations and the limits", async () => {
    const response = await report(scan._id);
    const html = response.text;

    expect(html).toContain("CodeSentinel analysis report");
    expect(html).toContain("report.js");
    expect(html).toContain(`${scan.score.total}</span> <span class="muted">/ 100`);
    expect(html).toContain(scan.score.rating);
    expect(html).toContain("Bugs and security");
    expect(html).toContain("not an industry-standard metric");
    expect(html).toContain("Issue distribution");
    expect(html).toContain("Improvement recommendations");
    expect(html).toContain("Use of eval()");
    expect(html).toContain("Possible hard-coded secret");
    expect(html).toContain("Potential issue");
    expect(html).toContain("Limitations");
    expect(html).toContain("Total findings");
  });

  test("the Markdown report has the same sections", async () => {
    const markdown = (await report(scan._id, "?format=md")).text;

    for (const heading of [
      "## Quality score",
      "## Issue distribution",
      "## Improvement recommendations",
      "## Code metrics",
      "## Findings",
      "## Limitations",
    ]) {
      expect(markdown).toContain(heading);
    }
    expect(markdown).toContain("Use of eval()");
    expect(markdown).toContain("not an industry-standard metric");
  });

  test("HTML in the user's code is escaped, so the report cannot run a script", async () => {
    const html = (await report(scan._id)).text;

    expect(html).not.toMatch(/<script/i);
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  test("a saved AI explanation is included and escaped", async () => {
    const evalFinding = findings.find((item) => item.ruleId === "no-eval");

    await Finding.updateOne(
      { _id: evalFinding._id },
      {
        $set: {
          ai: {
            explanation: "<img src=x onerror=alert(1)>",
            cause: "The input is not checked.",
            impact: "Code can be run by an attacker.",
            solution: "Use JSON.parse.",
            correctedCode: "return JSON.parse(input);",
            prevention: ["Never use eval"],
            model: "test-model",
          },
        },
      }
    );

    const html = (await report(scan._id)).text;
    const markdown = (await report(scan._id, "?format=md")).text;

    expect(html).toContain("AI explanation");
    expect(html).toContain("test-model");
    expect(html).toContain("return JSON.parse(input);");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(markdown).toContain("AI explanation");
    expect(markdown).toContain("\\<img src=x onerror=alert(1)\\>");
  });

  test("code that contains backticks cannot break out of the Markdown code block", async () => {
    const created = (
      await createScan(app, user.token, 'export const a = eval("```");\n', "ticks.js")
    ).body;
    const markdown = (await report(created.scan._id, "?format=md")).text;

    expect(markdown).toContain("````");
  });

  test("a scan without findings says so without promising perfect code", async () => {
    const created = (
      await createScan(
        app,
        user.token,
        code("export function add(a, b) {", "  return a + b;", "}"),
        "clean.js"
      )
    ).body;
    const html = (await report(created.scan._id)).text;

    expect(html).toContain("No issues were found by the analyzers");
    expect(html).toContain("does not guarantee");
    expect(html).toContain("Nothing to improve here");
  });

  test("an older scan without a score still gives a report", async () => {
    const created = (
      await createScan(app, user.token, "export const a = 1;\n", "old.js")
    ).body;
    await Scan.updateOne({ _id: created.scan._id }, { $unset: { score: 1 } });

    const response = await report(created.scan._id);

    expect(response.status).toBe(200);
    expect(response.text).toContain("no quality score");
  });

  test("a re-scan gets its own file name with the version", async () => {
    const first = (await createScan(app, user.token, "export const a = 1;\n", "chain.js")).body;
    const second = (
      await request(app)
        .post(`/api/scans/${first.scan._id}/rescan`)
        .set(auth(user.token))
        .send({ code: "export const a = 2;\n" })
    ).body;

    const response = await report(second.scan._id);

    expect(response.headers["content-disposition"]).toContain("chain-v2.html");
  });
});

describe("report builder (no database)", () => {
  const fakeScan = {
    _id: "abc123",
    fileName: "my file (1).js",
    language: "javascript",
    version: 3,
    createdAt: "2026-11-28T09:30:00.000Z",
    metrics: { linesOfCode: 10 },
    analyzers: [{ name: "eslint", version: "10.0.0", status: "ok" }],
  };

  const fakeFinding = (overrides = {}) => ({
    ruleId: "no-eval",
    title: "Use of eval()",
    message: "eval can be harmful.",
    explanation: "eval runs text as code.",
    severity: "critical",
    kind: "confirmed",
    category: "security",
    line: 4,
    evidence: "eval(x)",
    ...overrides,
  });

  test("the file name is safe", () => {
    expect(reportFileName(fakeScan, "html")).toBe("codesentinel-report-my-file-1-v3.html");
    expect(reportFileName({ fileName: "", version: 1 }, "md")).toBe(
      "codesentinel-report-scan-v1.md"
    );
    expect(reportFileName({ fileName: "../../evil.js" }, "html")).toBe(
      "codesentinel-report-evil-v1.html"
    );
  });

  test("the distribution counts the findings", () => {
    const data = buildReportData(fakeScan, [
      fakeFinding(),
      fakeFinding({ severity: "warning", kind: "potential", category: "bug" }),
      fakeFinding({ severity: "warning" }),
    ]);

    expect(data.distribution.severity).toEqual({ critical: 1, warning: 2, suggestion: 0 });
    expect(data.distribution.kind).toEqual({ confirmed: 2, potential: 1 });
    expect(data.distribution.category.security).toBe(2);
    expect(data.scan.version).toBe(3);
  });

  test("a range of lines is shown as a range", () => {
    const html = renderHtml(buildReportData(fakeScan, [fakeFinding({ line: 3, endLine: 9 })]));
    const markdown = renderMarkdown(buildReportData(fakeScan, [fakeFinding({ line: 3, endLine: 9 })]));

    expect(html).toContain("Lines 3-9");
    expect(markdown).toContain("Lines 3-9");
  });

  test("every text from the code is escaped in HTML", () => {
    const attack = '<b onmouseover="x">"&\'';
    const html = renderHtml(
      buildReportData(
        { ...fakeScan, fileName: attack },
        [fakeFinding({ title: attack, message: attack, evidence: attack, explanation: attack })]
      )
    );

    expect(html).not.toContain("<b onmouseover");
    expect(html).toContain("&lt;b onmouseover=&quot;x&quot;&gt;");
  });

  test("Markdown text cannot start HTML or break a table", () => {
    const markdown = renderMarkdown(
      buildReportData(fakeScan, [
        fakeFinding({ title: "<b>bold</b> | a|b", message: "line one\nline two" }),
      ])
    );

    expect(markdown).not.toContain("<b>bold</b>");
    expect(markdown).toContain("\\<b\\>bold\\</b\\> \\| a\\|b");
    expect(markdown).toContain("line one line two");
  });

  test("the report always has the limitations", () => {
    const html = renderHtml(buildReportData(fakeScan, []));
    const markdown = renderMarkdown(buildReportData(fakeScan, []));

    for (const text of [html, markdown]) {
      expect(text).toContain("static analysis");
      expect(text).toContain("false alarms");
      expect(text).toContain("AI explanations");
    }
  });
});