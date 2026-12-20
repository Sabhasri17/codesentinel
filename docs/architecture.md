# CodeSentinel architecture

## Overview

```mermaid
flowchart LR
  User([User in the browser]) --> Client[React app<br/>Vite, Monaco, Recharts]
  Client -->|REST + JWT| API[Express API]
  API --> DB[(MongoDB Atlas)]
  API --> Engine[Analysis engine<br/>ESLint, pattern checks, duplicate detector]
  API --> Score[Scoring and comparison]
  API --> AI[AI providers<br/>Gemini or Claude]
```

The browser never talks to the database or to the AI. Everything goes through the API, which checks the login and the owner of every record.

## Backend layers

A request passes through these layers, in this order:

1. **Middleware:** helmet (security headers), CORS, JSON reader (1 MB limit), rate limits.
2. **Route:** matches the URL.
3. **`protect`:** checks the JWT and loads the user.
4. **Validator:** `express-validator` rules, then `validate` returns 400 with a list of problems.
5. **Controller:** the logic of one endpoint. Every database query includes `user: req.user._id`.
6. **Services:** analysis, scoring, comparison, AI, reports.
7. **Models:** Mongoose schemas.
8. **Error handler:** one JSON format for all errors. Stack traces only outside production.

## The analysis engine

`services/analysis/index.js` runs a list of **adapters** for the language of the code. Each adapter has one function, `run({ code, lines, language })`, and returns `findings` and `metrics`.

| Adapter | What it does |
|---|---|
| `eslintAdapter` | ESLint with recommended and extra rules. It also measures the complexity of every function |
| `patternAdapter` | Line checks for hard-coded secrets, SQL built with string joining, `innerHTML`, `document.write`, off-by-one loops. These are heuristics, so findings are "potential" |
| `duplicateAdapter` | Finds blocks of lines that repeat (ignoring spaces, comments and brackets) |

If one adapter fails, the others still give results. The engine then:

- looks up each finding in the **rule catalog** (`ruleCatalog.js`) for its title, severity, kind (confirmed or potential), category and explanation. The AI cannot change these;
- sorts the findings, limits them to 500 and calculates the summary;
- adds a **fingerprint** to each finding: a hash of the rule and the text of the flagged line (not the line number).

To support a new language, add its adapters to `ADAPTERS_BY_LANGUAGE`, the language to the `enum` in the `Scan` model and the language to the client list.

## Quality score

`services/scoring/index.js` is a pure function. The score has four parts: bugs and security (50), complexity (20), duplication (15), maintainability (15). Each finding has weighted points (critical 5, warning 2, suggestion 0.5; a potential finding counts half). A part loses points in proportion to its weighted points per 100 lines. Caps: a syntax error limits the score to 20, three confirmed critical issues to 59, one to 79. Recommendations are calculated by scoring the code again without a group of problems. The method is saved with the score and shown to the user.

## Fix verification

A re-scan creates a new scan with `parentScan`, `rootScan` and `version`. The comparison matches findings by **fingerprint**:

- in the old scan but not in the new one: **resolved**
- in both: **remaining**
- only in the new scan: **new**

Because the fingerprint does not use the line number, moving code down does not create new issues. If a flagged line is edited but the same problem remains, it can appear as one resolved and one new issue. The screen says this.

```mermaid
sequenceDiagram
  participant U as User
  participant C as React app
  participant S as API
  participant D as MongoDB
  U->>C: Change the code, click Verify fix
  C->>S: POST /api/scans/:id/rescan
  S->>D: Load the old scan and its findings (owner only)
  S->>S: Analyze the new code, calculate the score
  S->>D: Save the new scan (version + 1) and its findings
  S->>S: Compare by fingerprint
  S-->>C: New scan and comparison
  C-->>U: Resolved, remaining and new issues
```

## AI explanations

```mermaid
sequenceDiagram
  participant C as React app
  participant S as API
  participant A as AI provider
  C->>S: POST /api/scans/:id/explain (finding ids)
  S->>S: Check owner, use the saved explanation if there is one
  S->>A: One finding and a few lines of code, marked as untrusted data
  A-->>S: JSON answer
  S->>S: Validate the answer (only known fields, limits on length)
  S->>S: Save it on the finding
  S-->>C: Explanation
```

Safety measures:

- the finding (rule, severity, line) comes from the analyzer. The AI only fills in text fields. Extra fields in its answer are dropped, so it cannot invent findings;
- the user's code is wrapped in `<untrusted_code>` tags and the prompt says it is data, not instructions. The closing tag is removed from the code;
- an answer that is not valid JSON in the expected shape is rejected (one retry);
- API errors are turned into safe messages. The key stays on the server;
- the React app shows AI text as plain text.

Providers are small files in `services/ai`. Adding one means adding a file with `askModel({ system, user })` and a line in `services/ai/index.js`.

## Frontend

- **Context:** `AuthContext` (user and token), `ThemeContext` (dark or light).
- **Route guards:** `ProtectedRoute` and `GuestRoute`.
- **Services:** one file per area (`authService`, `scanService`, `projectService`, `dashboardService`). `api.js` adds the token to every request and logs the user out when a saved token is refused.
- **Pages:** landing, login, register, dashboard, editor, scan result, re-scan, compare, history, projects, profile.
- The loading state of pages is calculated from a request key, so a new request never shows old data.

## Testing approach

- Backend tests run on a separate `_test` MongoDB database and refuse to run on any other.
- The AI service is always replaced by a fake in tests.
- `scripts/generateTestReport.js` runs everything and writes the report from the real results.