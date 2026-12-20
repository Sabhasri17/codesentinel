# CodeSentinel testing report

Generated automatically by `scripts/generateTestReport.js` on 2026-12-19T15:58:38.094Z.
Every number below comes from the test run that created this file. Nothing was typed by hand.

## Environment

| Item | Value |
|---|---|
| Node.js | v24.13.0 |
| Operating system | Windows_NT 10.0.26300 (x64) |
| Backend tests | Jest + Supertest, on a separate `_test` MongoDB database |
| Frontend tests | Vitest + React Testing Library (jsdom) |
| AI | Never called in tests (the AI service is replaced by a fake) |

## Summary

| Part | Test files | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| Backend | 14 | 284 | 0 | 0 |
| Frontend | 18 | 181 | 0 | 0 |
| **Total** | 32 | **465** | **0** | 0 |


## Backend tests

| Test file | Passed | Failed | Skipped | Time |
|---|---:|---:|---:|---:|
| `server/tests/aiProvider.test.js` | 29 | 0 | 0 | 0.1 s |
| `server/tests/analysis.test.js` | 16 | 0 | 0 | 0.8 s |
| `server/tests/auth.test.js` | 20 | 0 | 0 | 10.3 s |
| `server/tests/comparison.test.js` | 11 | 0 | 0 | 0.7 s |
| `server/tests/detection.test.js` | 29 | 0 | 0 | 0.9 s |
| `server/tests/explain.test.js` | 17 | 0 | 0 | 8.7 s |
| `server/tests/production.test.js` | 11 | 0 | 0 | 3.7 s |
| `server/tests/projects.test.js` | 50 | 0 | 0 | 141.8 s |
| `server/tests/ratelimit.test.js` | 2 | 0 | 0 | 5.1 s |
| `server/tests/report.test.js` | 20 | 0 | 0 | 31.7 s |
| `server/tests/rescan-history.test.js` | 22 | 0 | 0 | 57.0 s |
| `server/tests/scans.test.js` | 18 | 0 | 0 | 14.8 s |
| `server/tests/scoring.test.js` | 22 | 0 | 0 | 0.6 s |
| `server/tests/security.test.js` | 17 | 0 | 0 | 8.6 s |

### Failed backend tests

No failed tests.

## Frontend tests

| Test file | Passed | Failed | Skipped | Time |
|---|---:|---:|---:|---:|
| `client/src/components/FindingCard.test.jsx` | 12 | 0 | 0 | 1.2 s |
| `client/src/components/ReportButtons.test.jsx` | 5 | 0 | 0 | 0.8 s |
| `client/src/components/RouteGuards.test.jsx` | 4 | 0 | 0 | 0.2 s |
| `client/src/components/ScanProject.test.jsx` | 6 | 0 | 0 | 1.1 s |
| `client/src/components/ScoreCard.test.jsx` | 8 | 0 | 0 | 0.6 s |
| `client/src/context/context.test.jsx` | 9 | 0 | 0 | 0.8 s |
| `client/src/layouts/AppLayout.test.jsx` | 3 | 0 | 0 | 0.8 s |
| `client/src/pages/authPages.test.jsx` | 12 | 0 | 0 | 11.0 s |
| `client/src/pages/ComparePage.test.jsx` | 14 | 0 | 0 | 2.0 s |
| `client/src/pages/DashboardPage.test.jsx` | 6 | 0 | 0 | 0.9 s |
| `client/src/pages/EditorPage.test.jsx` | 15 | 0 | 0 | 1.9 s |
| `client/src/pages/HistoryPage.test.jsx` | 21 | 0 | 0 | 5.9 s |
| `client/src/pages/ProjectsPage.test.jsx` | 18 | 0 | 0 | 5.2 s |
| `client/src/pages/RescanPage.test.jsx` | 7 | 0 | 0 | 1.4 s |
| `client/src/pages/ScanResultPage.test.jsx` | 16 | 0 | 0 | 4.2 s |
| `client/src/services/api.test.js` | 5 | 0 | 0 | 0.0 s |
| `client/src/utils/download.test.js` | 9 | 0 | 0 | 0.0 s |
| `client/src/utils/utils.test.js` | 11 | 0 | 0 | 0.1 s |

### Failed frontend tests

No failed tests.

## What is covered (the mapping of areas to files was written by hand)

| Area | Test files |
|---|---|
| Registration and login | `server/tests/auth.test.js`, `client/src/pages/authPages.test.jsx` |
| Authentication (tokens) | `server/tests/auth.test.js`, `client/src/services/api.test.js`, `client/src/context/context.test.jsx`, `client/src/components/RouteGuards.test.jsx` |
| API authorization (users only see their own data) | `server/tests/scans.test.js`, `server/tests/rescan-history.test.js`, `server/tests/explain.test.js` |
| Code submission | `server/tests/scans.test.js`, `client/src/pages/EditorPage.test.jsx` |
| Static analysis and finding classification | `server/tests/analysis.test.js`, `server/tests/scans.test.js` |
| Detection on known vulnerable and corrected code | `server/tests/detection.test.js` |
| AI explanation responses and failure handling | `server/tests/aiProvider.test.js`, `server/tests/explain.test.js`, `client/src/components/FindingCard.test.jsx` |
| Quality score | `server/tests/scoring.test.js`, `client/src/components/ScoreCard.test.jsx` |
| Fix verification | `server/tests/comparison.test.js`, `server/tests/rescan-history.test.js`, `client/src/pages/ComparePage.test.jsx`, `client/src/pages/RescanPage.test.jsx` |
| Scan history and dashboard | `server/tests/rescan-history.test.js`, `client/src/pages/HistoryPage.test.jsx`, `client/src/pages/DashboardPage.test.jsx` |
| Downloadable reports | `server/tests/report.test.js`, `client/src/components/ReportButtons.test.jsx`, `client/src/utils/download.test.js` |
| Projects | `server/tests/projects.test.js`, `client/src/pages/ProjectsPage.test.jsx`, `client/src/components/ScanProject.test.jsx` |
| Security (headers, CORS, injection, rate limits, code never executed) | `server/tests/security.test.js`, `server/tests/ratelimit.test.js` |
| Screens and navigation | `client/src/pages/ScanResultPage.test.jsx`, `client/src/layouts/AppLayout.test.jsx` |

## Detection regression dataset

Generated: 2026-12-19T15:57:51.257Z

| Check | Result |
|---|---|
| Vulnerable cases | 17 cases, 18 of 18 expected rule detections found |
| Missed detections | none |
| Corrected cases | 10 cases, 10 with no findings, 0 findings raised in total |
| Forbidden rules raised on fixed code | none |
| Sample file (vulnerable) | 16 findings, 5 critical, 10 of 10 expected rules |
| Sample file (corrected) | 0 findings |

> These numbers describe ONLY this small labelled dataset. They are not a general accuracy claim.

## Dependency audit

| Package | Vulnerabilities | Details |
|---|---:|---|
| server (backend) | 22 | critical 3, high 0, moderate 19, low 0, info 0 |
| client (frontend) | 4 | critical 1, high 1, moderate 1, low 1, info 0 |

`npm audit` results change every day. Run `npm audit` inside `server` and `client` to see the details.

## What these results do not prove

- The detection numbers describe a **small dataset written by the developer**. They show that the analyzers behave as designed (a regression test). They are **not** a measure of accuracy on real-world code.
- Tests run against a fake AI. The quality of real AI answers depends on the AI model.
- The tests do not replace a security review or a penetration test.
- The browser-only parts (the real Monaco editor, the charts, the visual design) are not covered by these tests and were checked by hand.
