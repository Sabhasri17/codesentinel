# Database schema

Database: MongoDB, used through Mongoose. There are four collections.

```mermaid
erDiagram
  USER ||--o{ PROJECT : owns
  USER ||--o{ SCAN : owns
  PROJECT |o--o{ SCAN : groups
  SCAN ||--o{ FINDING : has
  SCAN |o--o{ SCAN : "is a re-scan of"
  USER ||--o{ FINDING : owns
```

**Access rule:** every query that reads or changes a project, scan or finding also filters by the logged-in user. A record of another user behaves as if it did not exist (404).

## `users`

| Field | Type | Notes |
|---|---|---|
| `name` | String | 2 to 50 characters |
| `email` | String | required, unique index, saved in lower case |
| `password` | String | bcrypt hash (cost 12). `select: false`, never sent in a response |
| `role` | String | `user` or `admin`, default `user` |
| `createdAt`, `updatedAt` | Date | automatic |

## `projects`

| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId, ref `User` | owner |
| `name` | String | 2 to 60 characters |
| `description` | String | at most 300 characters |
| `nameKey` | String | the name in lower case, used to find duplicates. `select: false` |
| `createdAt`, `updatedAt` | Date | automatic |

Index: unique `{ user, nameKey }`, so one user cannot have two projects with the same name.
The numbers of a project (scan count, latest and average score) are calculated from `scans` when needed. They are not stored.

## `scans`

| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId, ref `User` | owner, indexed |
| `project` | ObjectId, ref `Project` | `null` when the scan is in no project |
| `parentScan` | ObjectId, ref `Scan` | the scan this one is a re-scan of |
| `rootScan` | ObjectId, ref `Scan` | the first scan of the chain, indexed. `null` for a first scan |
| `version` | Number | 1 for a first scan, parent version + 1 for a re-scan |
| `fileName` | String | at most 100 characters |
| `language` | String | `javascript` |
| `code` | String | at most 200,000 characters. `select: false`, loaded only when needed |
| `summary` | Object | `total`, `critical`, `warning`, `suggestion`, `confirmed`, `potential`, `truncated` |
| `metrics` | Object | `totalLines`, `linesOfCode`, `functionCount`, `maxComplexity`, `averageComplexity`, `duplicateBlocks`, `duplicatedLines` |
| `analyzers` | Array | `name`, `version`, `status` (`ok` or `failed`) of each analyzer that ran |
| `score` | Object | `total` (0 to 100), `rating`, `beforeCap`, `adjustment`, `components` (4 parts), `cap`, `distribution`, `recommendations`, `method` |
| `createdAt`, `updatedAt` | Date | automatic |

Index: `{ user: 1, createdAt: -1 }` (the newest scans of a user).
Scans created before scoring was added have no `score`. The script `server/scripts/backfillScores.js` adds it.

## `findings`

| Field | Type | Notes |
|---|---|---|
| `scan` | ObjectId, ref `Scan` | |
| `user` | ObjectId, ref `User` | owner |
| `ruleId` | String | for example `no-eval` or `cs/hardcoded-secret` |
| `source` | String | `eslint`, `pattern` or `duplicate` |
| `title`, `message`, `explanation` | String | text from the rule catalog and the analyzer |
| `severity` | String | `critical`, `warning` or `suggestion` |
| `kind` | String | `confirmed` or `potential` |
| `category` | String | `bug`, `security`, `syntax`, `complexity`, `maintainability`, `style`, `duplicate` |
| `fileName`, `line`, `column`, `endLine`, `endColumn` | | position in the code |
| `evidence` | String | the flagged line of code (at most 600 characters) |
| `fingerprint` | String | hash of the rule and the text of the flagged line. Used to match findings between two scans |
| `ai` | Object, optional | saved AI explanation: `explanation`, `cause`, `impact`, `solution`, `correctedCode`, `prevention[]`, `model`, `generatedAt` |

Indexes: `{ scan: 1, line: 1 }` and `{ user: 1, severity: 1 }`.

## When records are deleted

- Deleting a project keeps its scans (`project` becomes `null`). With `deleteScans=true` the scans and their findings are deleted.
- If saving the findings of a new scan fails, the scan is deleted again, so a scan never exists without its findings.