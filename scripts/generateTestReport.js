// Runs every test and writes docs/testing-report.md from the REAL results.
// Nothing in the report is typed by hand: every number comes from the test run.
//
// Run it from the project root:   node scripts/generateTestReport.js

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
const SERVER = path.join(ROOT, "server");
const CLIENT = path.join(ROOT, "client");
const DOCS = path.join(ROOT, "docs");

const BACKEND_JSON = path.join(SERVER, "test-results", "backend.json");
const FRONTEND_JSON = path.join(CLIENT, "test-results", "frontend.json");
const DETECTION_JSON = path.join(SERVER, "test-results", "detection-summary.json");

function run(title, command, args, cwd) {
  console.log(`\n=== ${title} ===`);
  return spawnSync(command, args, { cwd, stdio: "inherit" });
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function runAudit(cwd) {
  const result = spawnSync("npm audit --json", {
    cwd,
    encoding: "utf8",
    shell: true,
    maxBuffer: 20 * 1024 * 1024,
  });

  try {
    const data = JSON.parse(result.stdout);

    if (data.metadata && data.metadata.vulnerabilities) {
      return { ok: true, counts: data.metadata.vulnerabilities };
    }
    if (data.error) {
      return { ok: false, reason: data.error.summary || data.error.code };
    }
  } catch {
    // fall through
  }

  return {
    ok: false,
    reason: "npm audit could not be run (no internet, or the npm registry did not answer).",
  };
}

// Turns a Jest or Vitest JSON file into numbers we can show
function summarize(json) {
  if (!json) return null;

  const suites = (json.testResults || []).map((suite) => {
    const tests = suite.assertionResults || [];
    const count = (status) => tests.filter((item) => item.status === status).length;

    return {
      file: path.relative(ROOT, suite.name || "").replace(/\\/g, "/"),
      passed: count("passed"),
      failed: count("failed"),
      skipped: tests.length - count("passed") - count("failed"),
      ms: Math.max(0, (suite.endTime || 0) - (suite.startTime || 0)),
      tests,
      status: suite.status,
    };
  });

  const sum = (field) => suites.reduce((total, suite) => total + suite[field], 0);

  const failures = [];
  for (const suite of suites) {
    for (const test of suite.tests) {
      if (test.status === "failed") {
        failures.push({
          file: suite.file,
          name: test.fullName || test.title,
          message: String((test.failureMessages || [""])[0]).split("\n")[0].slice(0, 300),
        });
      }
    }
  }

  return {
    suites,
    totalFiles: suites.length,
    failedFiles: suites.filter((suite) => suite.failed > 0 || suite.status === "failed").length,
    passed: sum("passed"),
    failed: sum("failed"),
    skipped: sum("skipped"),
    failures,
  };
}

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;

function suiteTable(summary) {
  const rows = summary.suites
    .slice()
    .sort((a, b) => a.file.localeCompare(b.file))
    .map(
      (suite) =>
        `| \`${suite.file}\` | ${suite.passed} | ${suite.failed} | ${suite.skipped} | ${seconds(suite.ms)} |`
    );

  return [
    "| Test file | Passed | Failed | Skipped | Time |",
    "|---|---:|---:|---:|---:|",
    ...rows,
  ].join("\n");
}

function failureList(summary) {
  if (summary.failures.length === 0) return "No failed tests.";

  return summary.failures
    .map((item) => `- \`${item.file}\`: ${item.name}\n  - ${item.message}`)
    .join("\n");
}

function auditTable(server, client) {
  const row = (name, result) => {
    if (!result.ok) return `| ${name} | not run | ${result.reason} |`;
    const c = result.counts;
    return `| ${name} | ${c.total} | critical ${c.critical}, high ${c.high}, moderate ${c.moderate}, low ${c.low}, info ${c.info} |`;
  };

  return [
    "| Package | Vulnerabilities | Details |",
    "|---|---:|---|",
    row("server (backend)", server),
    row("client (frontend)", client),
  ].join("\n");
}

function detectionSection(detection) {
  if (!detection) {
    return "The detection dataset has not been run yet (run `npm test` inside `server`).";
  }

  const v = detection.vulnerable;
  const c = detection.corrected;
  const samples = detection.realSamples || {};
  const lines = [
    `Generated: ${detection.generatedAt}`,
    "",
    "| Check | Result |",
    "|---|---|",
    `| Vulnerable cases | ${v.cases} cases, ${v.detectedRules} of ${v.expectedRules} expected rule detections found |`,
    `| Missed detections | ${v.missed.length === 0 ? "none" : v.missed.map((m) => `${m.case}: ${m.rule}`).join("; ")} |`,
    `| Corrected cases | ${c.cases} cases, ${c.cleanCases} with no findings, ${c.findingsRaised} findings raised in total |`,
    `| Forbidden rules raised on fixed code | ${c.forbiddenRulesFound.length === 0 ? "none" : c.forbiddenRulesFound.map((m) => `${m.case}: ${m.rule}`).join("; ")} |`,
  ];

  if (samples.vulnerable) {
    lines.push(
      `| Sample file (vulnerable) | ${samples.vulnerable.findings} findings, ${samples.vulnerable.critical} critical, ${samples.vulnerable.detectedRules} of ${samples.vulnerable.expectedRules} expected rules |`
    );
  }
  if (samples.corrected) {
    lines.push(`| Sample file (corrected) | ${samples.corrected.findings} findings |`);
  }

  lines.push("", `> ${detection.note}`);

  return lines.join("\n");
}

function main() {
  fs.mkdirSync(path.join(SERVER, "test-results"), { recursive: true });
  fs.mkdirSync(path.join(CLIENT, "test-results"), { recursive: true });
  fs.mkdirSync(DOCS, { recursive: true });

  // Remove old results, so a failed run can never show old numbers
  for (const file of [BACKEND_JSON, FRONTEND_JSON]) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
  }

  run(
    "Backend tests (Jest + Supertest)",
    process.execPath,
    [
      "--experimental-vm-modules",
      "node_modules/jest/bin/jest.js",
      "--runInBand",
      "--json",
      `--outputFile=${BACKEND_JSON}`,
    ],
    SERVER
  );

  run(
    "Frontend tests (Vitest + React Testing Library)",
    process.execPath,
    [
      "node_modules/vitest/vitest.mjs",
      "run",
      "--reporter=default",
      "--reporter=json",
      `--outputFile.json=${FRONTEND_JSON}`,
    ],
    CLIENT
  );

  console.log("\n=== Dependency audit (needs internet) ===");
  const serverAudit = runAudit(SERVER);
  const clientAudit = runAudit(CLIENT);

  const backend = summarize(readJson(BACKEND_JSON));
  const frontend = summarize(readJson(FRONTEND_JSON));
  const detection = readJson(DETECTION_JSON);

  const missing = [];
  if (!backend) missing.push("backend (server/test-results/backend.json was not created)");
  if (!frontend) missing.push("frontend (client/test-results/frontend.json was not created)");

  const totalPassed = (backend?.passed || 0) + (frontend?.passed || 0);
  const totalFailed = (backend?.failed || 0) + (frontend?.failed || 0);

  const area = (label, files) => `| ${label} | ${files} |`;

  const report = `# CodeSentinel testing report

Generated automatically by \`scripts/generateTestReport.js\` on ${new Date().toISOString()}.
Every number below comes from the test run that created this file. Nothing was typed by hand.

## Environment

| Item | Value |
|---|---|
| Node.js | ${process.version} |
| Operating system | ${os.type()} ${os.release()} (${os.arch()}) |
| Backend tests | Jest + Supertest, on a separate \`_test\` MongoDB database |
| Frontend tests | Vitest + React Testing Library (jsdom) |
| AI | Never called in tests (the AI service is replaced by a fake) |

## Summary

| Part | Test files | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| Backend | ${backend ? backend.totalFiles : "n/a"} | ${backend ? backend.passed : "n/a"} | ${backend ? backend.failed : "n/a"} | ${backend ? backend.skipped : "n/a"} |
| Frontend | ${frontend ? frontend.totalFiles : "n/a"} | ${frontend ? frontend.passed : "n/a"} | ${frontend ? frontend.failed : "n/a"} | ${frontend ? frontend.skipped : "n/a"} |
| **Total** | ${(backend?.totalFiles || 0) + (frontend?.totalFiles || 0)} | **${totalPassed}** | **${totalFailed}** | ${(backend?.skipped || 0) + (frontend?.skipped || 0)} |

${missing.length > 0 ? `> Warning: results are missing for: ${missing.join("; ")}.\n` : ""}
## Backend tests

${backend ? suiteTable(backend) : "No result file was created."}

### Failed backend tests

${backend ? failureList(backend) : "n/a"}

## Frontend tests

${frontend ? suiteTable(frontend) : "No result file was created."}

### Failed frontend tests

${frontend ? failureList(frontend) : "n/a"}

## What is covered (the mapping of areas to files was written by hand)

| Area | Test files |
|---|---|
${area("Registration and login", "`server/tests/auth.test.js`, `client/src/pages/authPages.test.jsx`")}
${area("Authentication (tokens)", "`server/tests/auth.test.js`, `client/src/services/api.test.js`, `client/src/context/context.test.jsx`, `client/src/components/RouteGuards.test.jsx`")}
${area("API authorization (users only see their own data)", "`server/tests/scans.test.js`, `server/tests/rescan-history.test.js`, `server/tests/explain.test.js`")}
${area("Code submission", "`server/tests/scans.test.js`, `client/src/pages/EditorPage.test.jsx`")}
${area("Static analysis and finding classification", "`server/tests/analysis.test.js`, `server/tests/scans.test.js`")}
${area("Detection on known vulnerable and corrected code", "`server/tests/detection.test.js`")}
${area("AI explanation responses and failure handling", "`server/tests/aiProvider.test.js`, `server/tests/explain.test.js`, `client/src/components/FindingCard.test.jsx`")}
${area("Quality score", "`server/tests/scoring.test.js`, `client/src/components/ScoreCard.test.jsx`")}
${area("Fix verification", "`server/tests/comparison.test.js`, `server/tests/rescan-history.test.js`, `client/src/pages/ComparePage.test.jsx`, `client/src/pages/RescanPage.test.jsx`")}
${area("Scan history and dashboard", "`server/tests/rescan-history.test.js`, `client/src/pages/HistoryPage.test.jsx`, `client/src/pages/DashboardPage.test.jsx`")}
${area("Downloadable reports", "`server/tests/report.test.js`, `client/src/components/ReportButtons.test.jsx`, `client/src/utils/download.test.js`")}
${area("Projects", "`server/tests/projects.test.js`, `client/src/pages/ProjectsPage.test.jsx`, `client/src/components/ScanProject.test.jsx`")}
${area("Security (headers, CORS, injection, rate limits, code never executed)", "`server/tests/security.test.js`, `server/tests/ratelimit.test.js`")}
${area("Screens and navigation", "`client/src/pages/ScanResultPage.test.jsx`, `client/src/layouts/AppLayout.test.jsx`")}

## Detection regression dataset

${detectionSection(detection)}

## Dependency audit

${auditTable(serverAudit, clientAudit)}

\`npm audit\` results change every day. Run \`npm audit\` inside \`server\` and \`client\` to see the details.

## What these results do not prove

- The detection numbers describe a **small dataset written by the developer**. They show that the analyzers behave as designed (a regression test). They are **not** a measure of accuracy on real-world code.
- Tests run against a fake AI. The quality of real AI answers depends on the AI model.
- The tests do not replace a security review or a penetration test.
- The browser-only parts (the real Monaco editor, the charts, the visual design) are not covered by these tests and were checked by hand.
`;

  fs.writeFileSync(path.join(DOCS, "testing-report.md"), report);

  console.log("\n==================================================");
  console.log(`Backend : ${backend ? `${backend.passed} passed, ${backend.failed} failed` : "no result"}`);
  console.log(`Frontend: ${frontend ? `${frontend.passed} passed, ${frontend.failed} failed` : "no result"}`);
  console.log("Report  : docs/testing-report.md");
  console.log("==================================================");

  process.exit(totalFailed === 0 && missing.length === 0 ? 0 : 1);
}

main();