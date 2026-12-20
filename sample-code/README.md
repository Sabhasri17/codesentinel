# Sample code

| Folder | Purpose |
|---|---|
| `vulnerable/sample1.js` | JavaScript with problems on purpose: an undefined variable, an unused variable, `eval`, loose equality, deep nesting, a hard-coded secret, SQL built with string joining, `innerHTML`, an off-by-one loop and duplicated code |
| `corrected/sample1.js` | The same functions written safely |

Use them to try the application: paste `vulnerable/sample1.js` into the editor, read the findings, then verify the fix with `corrected/sample1.js`.

The labelled cases used by the detection tests are in `server/tests/fixtures/detectionCases.js`: 17 vulnerable cases and 10 corrected cases. Each case lists the rules that must (or must not) be reported.

Check what the analyzers say about the samples without starting the server:

```bash
cd server
node scripts/analyzeFile.js ../sample-code/vulnerable/sample1.js
node scripts/analyzeFile.js ../sample-code/corrected/sample1.js
```