# CodeSentinel API

Base URL (local): `http://localhost:5000/api`

All endpoints except `/health`, `/auth/register` and `/auth/login` need the header:

```
Authorization: Bearer <token>
```

## Responses and errors

Success responses have `"success": true`. Errors look like this:

```json
{ "success": false, "message": "Validation failed", "errors": [{ "field": "email", "message": "Please enter a valid email address" }] }
```

| Status | Meaning |
|---|---|
| 400 | Invalid input (the `errors` list says which field) |
| 401 | No token, or the token is invalid or expired |
| 404 | The record does not exist **or belongs to another user** |
| 409 | Duplicate (email or project name) |
| 413 | Request body larger than 1 MB |
| 429 | Rate limit reached |
| 502 / 503 / 504 | The AI service failed, is not set up, or took too long |

## Rate limits

| Area | Limit |
|---|---|
| All `/api` routes | 200 requests per 15 minutes per address |
| `/api/auth` | 100 per 15 minutes in development, 20 in production |
| `/api/scans` (all scan routes) | 30 per minute |
| AI explanations | 30 per 15 minutes per user |

## Health

### `GET /health`
No login. `200` with `{ "status": "ok", "database": "connected", "uptimeSeconds": 12 }`. `503` if the database is not connected.

## Authentication

### `POST /auth/register`
Body: `name` (2 to 50 characters), `email`, `password` (8 to 72 characters, with a letter and a number).
`201`: `{ "token": "...", "user": { "_id", "name", "email", "role", "createdAt" } }`. `409` if the email exists. The role is always `user`.

### `POST /auth/login`
Body: `email`, `password`. `200`: same shape as register. `401`: `Invalid email or password.` (the same message for a wrong password and an unknown email).

### `GET /auth/me`
`200`: `{ "user": { ... } }`.

## Scans

### `POST /scans`
Body:

| Field | Required | Notes |
|---|---|---|
| `code` | yes | text, not empty, at most 200,000 characters |
| `language` | no | `javascript` (default). Other values give 400 |
| `fileName` | no | 1 to 100 characters, cleaned. Default `untitled.js` |
| `project` | no | id of one of your projects |

`201`: `{ "scan": { ... }, "findings": [ ... ] }`. The scan has `summary`, `metrics`, `analyzers` and `score`. The code is not sent back.
`404` if the project is not yours.

### `GET /scans`
Query: `page`, `limit` (1 to 50), `search` (file name), `language`, `sort` (`newest`, `oldest`, `score-high`, `score-low`), `critical` (`true`), `project` (a project id or `none`).
`200`: `{ "scans": [ ... ], "pagination": { "page", "limit", "total", "pages" } }`. Each scan has `project` as `{ "_id", "name" }` or `null`.

### `GET /scans/:id`
`200`: `{ "scan": { ..., "code": "...", "project": { "_id", "name" } | null } }`.

### `GET /scans/:id/findings`
Query (all optional): `severity` (`critical`, `warning`, `suggestion`), `kind` (`confirmed`, `potential`), `category`.
`200`: `{ "count": 3, "findings": [ { "ruleId", "title", "severity", "kind", "category", "line", "evidence", "explanation", "ai": { ... } } ] }`.

### `POST /scans/:id/rescan`
Body: `{ "code": "..." }`. Same language and file name as the earlier scan, same project.
`201`: `{ "scan", "findings", "comparison": { "from", "to", "scoreChange", "verdict", "counts", "resolved", "remaining", "introduced" } }`. `verdict` is `improved`, `worse`, `mixed` or `unchanged`.

### `GET /scans/compare?from=<id>&to=<id>`
Compares two of your scans (`from` and `to` must differ). `200`: `{ "comparison": { ... } }`.

### `GET /scans/:id/history`
All versions of the same file, oldest first. `200`: `{ "rootId", "current", "scans": [ { "_id", "version", "parentScan", "score": { "total" }, "summary": { "total" } } ] }`.

### `GET /scans/:id/report?format=html|md`
Downloads the report as a file (`html` is the default). The file name looks like `codesentinel-report-sample-v1.html`.

### `PUT /scans/:id/project`
Body: `{ "project": "<project id>" }` or `{ "project": null }`. Moves the scan and all its re-scans.
`200`: `{ "project": { "_id", "name" } | null, "updated": 2 }`.

### `POST /scans/:id/explain`
Body: `{ "findingIds": ["<id>", ...], "regenerate": false }` (1 to 10 ids).
`200`: `{ "results": [ { "findingId", "status": "generated" | "cached" | "failed", "ai": { ... }, "error": "..." } ] }`.
If every finding fails, the error is returned as an error response instead. `503` if the AI is not set up.

## Projects

| Method and path | Description |
|---|---|
| `POST /projects` | Body `name` (2 to 60), `description` (optional, at most 300). `201`. `409` for a name you already use (not case sensitive). At most 50 projects per user |
| `GET /projects` | Your projects, newest change first. Optional `search`. Each project has `stats`: `scanCount`, `lastScanAt`, `latestScore`, `averageScore` |
| `GET /projects/:id` | One project with `stats` |
| `PUT /projects/:id` | Body `name` and/or `description` |
| `DELETE /projects/:id` | The scans are kept and become unassigned. With `?deleteScans=true` the scans and their findings are deleted too. `200`: `{ "scansRemoved", "scansDetached" }` |

## Dashboard

### `GET /dashboard/summary`
`200`:

```json
{
  "totals": { "totalScans": 15, "totalIssues": 120, "critical": 30, "warning": 60, "suggestion": 30, "scoredScans": 15 },
  "averageScore": 68.4,
  "recentScans": [ ],
  "chart": [ { "id": "...", "fileName": "a.js", "createdAt": "...", "score": 72, "total": 3 } ]
}
```

`averageScore` is `null` when no scan has a score. All numbers are calculated from the saved scans.