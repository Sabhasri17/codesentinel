# CodeSentinel security checklist

Status: ✅ done and tested · 🟡 done with a known limit · ⏳ still to do (Phase 9)

## Checklist from the project requirements

| # | Requirement | Status | Where / how it is tested |
|---|---|---|---|
| 1 | JWT authentication | ✅ | `server/src/middleware/authMiddleware.js`. Tests: no token, wrong header, changed token, wrong secret, expired token, deleted user (`auth.test.js`) |
| 2 | Password hashing with bcrypt | ✅ | `bcryptjs` with cost 12 in `models/User.js`. Tests: the saved value is a hash, no response contains a password or a hash (`auth.test.js`, `security.test.js`) |
| 3 | API input validation | ✅ | `express-validator` rules in `server/src/validators/`. Tests: wrong types, operator objects, too long code, bad ids, bad query values |
| 4 | Rate limiting | ✅ | `app.js`: general, login and scan limits, plus a per-user AI limit. Test: `ratelimit.test.js` |
| 5 | Secure HTTP headers | ✅ | `helmet`. Test: `security.test.js` |
| 6 | CORS configuration | ✅ | Only `CLIENT_URL` is allowed. Test: `security.test.js` |
| 7 | File upload validation and size limits | 🟡 | Files are read in the browser (type and 200 KB limit, `EditorPage.test.jsx`) and sent as text. The server never receives a file. It limits the text to 200,000 characters and the request body to 1 MB |
| 8 | User-level resource authorization | ✅ | Every query uses `user: req.user._id`. Tests: another user gets 404 for read, re-scan, explain, compare and history |
| 9 | Environment variable protection | 🟡 | `.env` is listed in `.gitignore`, `.env.example` has no secrets, tests use a separate `_test` database. ⏳ Before the first Git commit run `git ls-files` and check that no `.env` file is listed |
| 10 | AI prompt-injection precautions | ✅ | Code is sent as untrusted data, the AI answer is validated and cannot add findings, AI text is shown as plain text. Tests: `aiProvider.test.js`, `explain.test.js`, `FindingCard.test.jsx`, manual test with the "HACKED" comment |
| 11 | Never execute uploaded code | ✅ | Code is only parsed. Tests: a file that writes a file and changes the environment is only analyzed (`security.test.js`, `analysis.test.js`) |

## Other protections

- A wrong password and an unknown email give the same answer (no account guessing).
- A user cannot register as admin.
- Operator objects such as `{ "$ne": null }` are rejected (no NoSQL injection through the body).
- Search text is escaped before it is used in a regular expression.
- Error messages from the AI service and stack traces are not sent to users in production.
- The raw AI API key is never sent to the browser, and never appears in a URL.

## Known limits (be honest about these)

1. **The login token is kept in `localStorage`.** A script injected into the page (XSS) could read it. React escapes all text, AI text is shown as plain text and helmet adds headers, but a cookie with `httpOnly` would be safer.
2. **The JWT lasts 7 days and cannot be revoked.** There is no logout on the server side.
3. **No email verification, password reset or account lock after many failed logins** (only rate limiting).
4. **Rate limits are kept in memory** per server process. They reset on restart. Behind a proxy (such as Render) the server must trust the proxy header: ⏳ `app.set("trust proxy", 1)` in Phase 9.
5. **The pattern checks are heuristics.** They can miss a problem or flag safe code. That is why they are labelled "potential".
6. **Only JavaScript is analyzed.** Semgrep is not included.
7. **AI explanations send a few lines of the user's code to the AI provider.** With a free plan the provider may use the data to improve its products. Do not analyze private code with the AI feature unless the terms allow it.
8. **MongoDB Atlas network access** is open to all addresses during development. ⏳ Restrict it in Phase 9.
9. **Dependencies:** see the audit table in `docs/testing-report.md`. Fix with `npm audit fix`, never with `--force` without reading what it changes.

## Before deployment (Phase 9)

- [ ] Strong random `JWT_SECRET` in the hosting service settings (not the development one)
- [ ] `NODE_ENV=production`
- [ ] `CLIENT_URL` set to the real frontend address
- [ ] `trust proxy` setting added
- [ ] Atlas network access limited, database user with a new strong password
- [ ] Check that `.env` files are not in Git
- [ ] Run `node scripts/generateTestReport.js` again and read the audit table