# CodeSentinel

**AI-Based Bug Detection and Code Quality Analyzer**

CodeSentinel is a full-stack web application (MERN stack) that helps students and developers find bugs, risky code and bad practices in their JavaScript code. Real static analyzers find the problems. An AI model then explains each problem in simple English. The AI only explains. It never decides what is a problem.

## Screenshots

| | |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Code editor](docs/screenshots/editor.png) |
| ![Results and score](docs/screenshots/results.png) | ![Findings with AI explanation](docs/screenshots/findings-ai.png) |
| ![Fix verification](docs/screenshots/compare.png) | ![Scan history](docs/screenshots/history.png) |

## Features

- **Static code analysis** with ESLint plus CodeSentinel's own pattern checks and a duplicate-code detector. Findings show title, severity, file, line, rule, the code, and an explanation.
- **Confirmed and potential findings.** A finding is "confirmed" when an analyzer is sure. Pattern-based warnings are "potential", because they can be false alarms.
- **AI explanations** (Google Gemini or Anthropic Claude): simple explanation, cause, impact, solution, corrected code and prevention tips. The AI answer is validated and saved.
- **Quality score** from 0 to 100 with a visible breakdown and improvement recommendations. It is a project-specific score, not an industry standard.
- **Fix verification.** Submit the fixed code and see which issues are resolved, which remain and which are new, with the score before and after.
- **Scan history** with search, sort, filters, pages, version chains (v1, v2, v3) and comparison of any two scans.
- **Projects** to group scans, with statistics for each project.
- **Downloadable reports** in HTML (print it to PDF) and Markdown.
- **Dashboard** with numbers and a quality chart that come from the saved scans.
- **Accounts:** registration, login, protected pages, profile. Every user sees only their own data.
- Dark and light themes, responsive layout.

## How it works

1. You paste code or upload a `.js` file in the Monaco editor.
2. The backend parses the code with ESLint and the other analyzers. **The code is never executed.**
3. The findings, metrics and score are saved in MongoDB.
4. You can ask the AI to explain a finding. Only a few lines around the finding are sent to the AI.
5. After you change the code, "Verify a fix" scans it again and compares the two scans.

More detail: [docs/architecture.md](docs/architecture.md).

## Tech stack

| Part | Technology |
|---|---|
| Frontend | React, Vite, React Router, Axios, Monaco Editor, Recharts |
| Backend | Node.js, Express 5, REST API, JWT, bcrypt (bcryptjs), express-validator, helmet, CORS, rate limiting |
| Database | MongoDB with Mongoose (MongoDB Atlas) |
| Analysis | ESLint, own pattern checks, own duplicate detector (modular adapters) |
| AI | Google Gemini or Anthropic Claude, through the backend only |
| Tests | Jest and Supertest (backend), Vitest and React Testing Library (frontend) |

## Project structure

```
CodeSentinel/
  client/                 React app (pages, components, context, services, utils)
  server/
    src/
      config/             settings and database connection
      controllers/        request handlers
      middleware/         login check, validation, error handling
      models/             User, Project, Scan, Finding
      routes/             API routes
      services/
        analysis/         analyzers (adapters), rule catalog
        scoring/          quality score
        comparison/       fix verification
        ai/               AI providers, prompts, answer validation
        reports/          HTML and Markdown reports
      validators/         input rules
    tests/                backend tests
    scripts/              helper scripts
  docs/                   documentation and the generated test report
  sample-code/            vulnerable and corrected code samples
  scripts/                test report and secret check scripts
```

## Getting started

### Requirements

- Node.js 20 or newer (tested with Node 24)
- A MongoDB database (a free MongoDB Atlas cluster works)
- Optional: a Google Gemini API key (it has a free tier) or an Anthropic API key, for AI explanations

### 1. Get the code

```bash
git clone https://github.com/Sabhasri17/codesentinel.git
cd codesentinel
```

### 2. Backend

```bash
cd server
npm install
```

Copy `.env.example` to `.env` and fill in the values (see the table below). Then:

```bash
npm run dev
```

The API runs on http://localhost:5000. Open http://localhost:5000/api/health to check it.

### 3. Frontend

```bash
cd client
npm install
```

Copy `.env.example` to `.env`. Then:

```bash
npm run dev
```

The website runs on http://localhost:5173.

## Environment variables

### Backend (`server/.env`)

| Name | Required | Meaning |
|---|---|---|
| `MONGODB_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Secret for login tokens, at least 32 random characters |
| `JWT_EXPIRES_IN` | no | How long a login lasts (default `7d`) |
| `CLIENT_URL` | in production | Address(es) of the website for CORS. Separate several with commas |
| `PORT` | no | Port of the API (default `5000`) |
| `NODE_ENV` | no | `development` or `production` |
| `AI_PROVIDER` | no | `gemini` or `anthropic` |
| `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | no | Key for the AI provider. Without a key the AI button shows a message and everything else works |
| `AI_MODEL` | with AI | Model name. Names change, so run `node scripts/listGeminiModels.js` for Gemini |
| `AI_TIMEOUT_MS` | no | How long to wait for the AI (default 30000) |
| `TRUST_PROXY` | no | Number of proxies in front of the server (default 1 in production, 0 otherwise) |
| `API_RATE_LIMIT`, `AUTH_RATE_LIMIT`, `SCAN_RATE_LIMIT` | no | Rate limit values |
| `MONGODB_URI_TEST` | for tests | A separate database whose name ends with `_test` |

### Frontend (`client/.env`)

| Name | Meaning |
|---|---|
| `VITE_API_URL` | Address of the API, for example `http://localhost:5000/api` |

Never commit `.env` files. Only the `.env.example` files belong in Git.

## Tests

```bash
cd server && npm test        # backend: Jest + Supertest, needs MONGODB_URI_TEST
cd client && npm test        # frontend: Vitest + React Testing Library
node scripts/generateTestReport.js   # runs everything and writes docs/testing-report.md
```

The tests never call a real AI service and never touch the real database. The backend tests refuse to run on a database whose name does not end with `_test`.

Last full run (2026-12-08): 273 backend tests and 181 frontend tests, all passing. The generated report with every test file and the dependency audit is in [docs/testing-report.md](docs/testing-report.md).

**About the detection numbers.** The detection tests use a small dataset written by the developer: 17 vulnerable cases (18 expected detections, all found) and 10 corrected cases (no findings). It is a regression test. It shows that the analyzers behave as designed. It is **not** a measure of accuracy on real-world code.

## API

The REST API is described in [docs/api-documentation.md](docs/api-documentation.md). The database design is in [docs/database-schema.md](docs/database-schema.md).

## Security

Security measures and their limits are listed in [docs/security-checklist.md](docs/security-checklist.md). In short: JWT login, bcrypt password hashing, input validation, rate limiting, secure headers, CORS, per-user access control on every query, protection against prompt injection in the AI feature, and uploaded code is never executed.

## Deployment

See [docs/deployment.md](docs/deployment.md).

Live demo: _add the link after deployment_

## Limitations and future work

- Only **JavaScript** is analyzed. TypeScript, Python and Java appear in the editor as "coming soon". Other languages need their own analyzer in `server/src/services/analysis`.
- **Semgrep is not included.** It needs Python, which most Node hosts do not provide. The analyzers are modular, so it can be added later.
- The analysis is **static**. Types are not checked and nothing is run, so it cannot find every bug.
- The pattern checks are heuristics. They can miss a problem or flag safe code. That is why their results are labelled "potential".
- AI explanations can contain mistakes. Always test corrected code. On a free AI plan the provider may use the data it receives, so do not analyze private code with the AI feature.
- The login token is kept in `localStorage`. There is no email verification, password reset or account lock.
- Rate limits are kept in memory, so they reset when the server restarts.

## Author

Sabhasri C S. GitHub: [Sabhasri17](https://github.com/Sabhasri17)