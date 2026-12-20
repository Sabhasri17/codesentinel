# Demo video script (about 4 minutes)

Record the screen with a free tool such as the Windows Game Bar (Win + G) or OBS. Use the dark theme, a large browser zoom (125%) and a clean browser profile.

Prepare first: two accounts are not needed, but have `sample-code/vulnerable/sample1.js` and `sample-code/corrected/sample1.js` ready, and one project called "Demo".

| Time | Show | Say |
|---|---|---|
| 0:00 | Landing page | What CodeSentinel is and who it helps. Static analysis finds the problems, AI explains them |
| 0:20 | Register and login | JWT login. Every user sees only their own data |
| 0:40 | Code editor | Paste the vulnerable sample, choose the project, click Analyze. The code is never executed |
| 1:10 | Results page | Score with its breakdown, the "not an industry standard" note, issue distribution |
| 1:40 | Findings | Confirmed and potential findings, filters, the code and the explanation |
| 2:00 | AI explanation | Click Explain with AI on `eval()`. It explains, it does not decide. Mention the safety checks |
| 2:30 | Verify a fix | Replace the code with the corrected sample. Resolved, remaining and new issues, score before and after |
| 3:00 | History and projects | Search, filters, compare two scans, project statistics |
| 3:20 | Report | Download the HTML report, show it |
| 3:40 | Tests and honesty | Show `docs/testing-report.md`. Say what is not covered: only JavaScript, no type checking, small test dataset |
| 3:55 | End | GitHub link and live demo link |

Upload the video to YouTube (unlisted is fine) and add the link to the README.