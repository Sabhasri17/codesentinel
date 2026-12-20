// Builds the downloadable analysis report (HTML and Markdown) for one scan.
// Every piece of text that comes from the user's code is escaped.

const SEVERITIES = ["critical", "warning", "suggestion"];
const KINDS = ["confirmed", "potential"];
const CATEGORIES = [
  "bug",
  "security",
  "syntax",
  "complexity",
  "maintainability",
  "style",
  "duplicate",
];

const SEVERITY_LABELS = {
  critical: "Critical",
  warning: "Warning",
  suggestion: "Suggestion",
};

const CATEGORY_LABELS = {
  bug: "Bug",
  security: "Security",
  syntax: "Syntax",
  complexity: "Complexity",
  maintainability: "Maintainability",
  style: "Style",
  duplicate: "Duplicate code",
};

const LIMITATIONS = [
  "CodeSentinel uses static analysis. It reads the code but never runs it, so it cannot find every bug.",
  "Findings marked potential come from pattern checks. They may be false alarms, so review them by hand.",
  "The quality score is made for CodeSentinel. It is not an industry-standard metric.",
  "AI explanations (when present) are written by an AI model and can contain mistakes. The analyzer result is the source of truth. Test any corrected code before you use it.",
  "An empty list of findings does not guarantee that the code is free of bugs.",
];

// ----- Small helpers -----
const HTML_ESCAPES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => HTML_ESCAPES[char]);

// Text that is placed in a Markdown line or table cell
const mdText = (value) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/([\\`*_[\]<>|&])/g, "\\$1");

// Inline code: backticks inside are removed so the code span cannot break
const mdCode = (value) => `\`${String(value ?? "").replace(/`/g, "")}\``;

// A code block. The fence is made longer than any run of backticks inside the text.
function fence(text) {
  let ticks = "```";
  while (String(text).includes(ticks)) ticks += "`";
  return `${ticks}\n${text}\n${ticks}`;
}

function formatDate(value) {
  try {
    return `${new Date(value).toISOString().replace("T", " ").slice(0, 16)} UTC`;
  } catch {
    return "—";
  }
}

const percent = (score, max) =>
  max > 0 ? Math.max(0, Math.min(100, Math.round((Number(score) / max) * 100))) : 0;

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

function countBy(findings, field, values) {
  return Object.fromEntries(
    values.map((value) => [value, findings.filter((item) => item[field] === value).length])
  );
}

function reportFileName(scan, extension) {
  const base =
    String(scan.fileName || "")
      .replace(/\.[^.]*$/, "")
      .replace(/[^A-Za-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "scan";

  return `codesentinel-report-${base}-v${scan.version || 1}.${extension}`;
}

// ----- The data of a report -----
// scan: a plain scan object. findings: plain finding objects, sorted by line.
function buildReportData(scan, findings, generatedAt = new Date()) {
  const list = findings.map((item) => ({
    ruleId: item.ruleId,
    title: item.title,
    message: item.message,
    explanation: item.explanation,
    severity: item.severity,
    kind: item.kind,
    category: item.category,
    line: item.line,
    endLine: item.endLine || item.line,
    evidence: item.evidence || "",
    ai: item.ai || null,
  }));

  return {
    generatedAt,
    scan: {
      id: String(scan._id),
      fileName: scan.fileName,
      language: scan.language,
      version: scan.version || 1,
      createdAt: scan.createdAt,
    },
    metrics: scan.metrics || {},
    analyzers: scan.analyzers || [],
    score: scan.score || null,
    distribution: {
      severity: countBy(list, "severity", SEVERITIES),
      kind: countBy(list, "kind", KINDS),
      category: countBy(list, "category", CATEGORIES),
    },
    findings: list,
  };
}

// ----- HTML report -----
const CSS = `
body{font-family:Arial,Helvetica,sans-serif;color:#1b2434;margin:0;background:#f4f6fb;line-height:1.5}
main{max-width:900px;margin:0 auto;padding:24px}
h1{margin:0 0 4px;font-size:26px}
h2{margin:32px 0 10px;padding-bottom:6px;border-bottom:2px solid #dbe2ef;font-size:20px}
h3{margin:0 0 6px;font-size:16px}
h4{margin:12px 0 2px;font-size:14px}
p{margin:6px 0}
table{width:100%;border-collapse:collapse;font-size:14px}
th,td{padding:7px 9px;border-bottom:1px solid #dbe2ef;text-align:left;vertical-align:top}
th{color:#5a6985;font-size:12px;text-transform:uppercase}
.num{font-family:Consolas,monospace;white-space:nowrap}
.muted{color:#5a6985}
.card{background:#fff;border:1px solid #dbe2ef;border-radius:10px;padding:16px 18px;margin:10px 0}
.score{display:flex;align-items:center;gap:20px;flex-wrap:wrap}
.score-number{font-size:48px;font-weight:700;line-height:1}
.score-rating{font-size:20px;font-weight:700}
.bar{height:8px;min-width:120px;background:#e3e9f4;border-radius:999px;overflow:hidden}
.bar span{display:block;height:100%;background:#3b6fe0}
.note{margin:12px 0;padding:8px 12px;border:1px dashed #9aa8c4;border-radius:8px;color:#5a6985;font-size:13px}
.banner{padding:8px 12px;background:#eef3ff;border:1px solid #c9d7f7;border-radius:8px;font-size:13px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px}
.finding{border-left:5px solid #9aa8c4}
.sev-critical{border-left-color:#dc2626}
.sev-warning{border-left-color:#b45309}
.sev-suggestion{border-left-color:#3b6fe0}
.badge{display:inline-block;padding:1px 9px;border:1px solid #9aa8c4;border-radius:999px;font-size:12px;font-weight:700}
.b-critical{color:#dc2626;border-color:#dc2626}
.b-warning{color:#b45309;border-color:#b45309}
.b-suggestion{color:#3b6fe0;border-color:#3b6fe0}
.b-confirmed{color:#059669;border-color:#059669}
.b-potential{color:#6d5bd0;border-color:#6d5bd0;border-style:dashed}
.meta{color:#5a6985;font-size:13px}
pre{margin:8px 0;padding:10px 12px;background:#f0f3fa;border:1px solid #dbe2ef;border-radius:6px;font-family:Consolas,monospace;font-size:12.5px;white-space:pre-wrap;word-break:break-word}
.ai{margin-top:10px;padding:10px 14px;border:1px solid #6d5bd0;border-radius:8px}
.ai-title{color:#6d5bd0;font-weight:700;font-size:13px}
footer{margin-top:32px;color:#5a6985;font-size:12px}
@media print{body{background:#fff}main{padding:0}.no-print{display:none}.card,.finding,.ai{break-inside:avoid}}
`;

function htmlScore(score) {
  if (!score) {
    return `<p>This scan has no quality score (it was created before scoring existed). Scan the code again to get one.</p>`;
  }

  const parts = (score.components || [])
    .map(
      (part) =>
        `<tr><td>${esc(part.label)}</td><td class="num">${esc(part.score)} / ${esc(part.max)}</td><td><div class="bar"><span style="width:${percent(part.score, part.max)}%"></span></div></td><td class="muted">${esc(part.details)}</td></tr>`
    )
    .join("");

  const cap =
    score.cap && score.cap.applied
      ? `<tr><td>Score limit</td><td class="num">${esc(score.adjustment)}</td><td></td><td class="muted">${esc(score.cap.reason)}</td></tr>`
      : "";

  const method = score.method
    ? `<p class="muted">How it is calculated: every finding has weighted points (critical ${esc(score.method.weights?.critical)}, warning ${esc(score.method.weights?.warning)}, suggestion ${esc(score.method.weights?.suggestion)}). A potential finding counts ${esc(Math.round((score.method.potentialFactor || 0) * 100))}% of that. Each part of the score loses points in proportion to its weighted points per 100 lines of code.</p>`
    : "";

  return `
<div class="card">
  <div class="score">
    <div><span class="score-number">${esc(score.total)}</span> <span class="muted">/ 100</span></div>
    <div><div class="score-rating">${esc(score.rating)}</div><div class="muted">CodeSentinel quality score</div></div>
  </div>
  <table style="margin-top:14px">
    <thead><tr><th>Part</th><th>Points</th><th></th><th>Details</th></tr></thead>
    <tbody>${parts}${cap}</tbody>
  </table>
  ${method}
  <p class="note">This score is made for CodeSentinel. It is not an industry-standard metric, so use it to compare your own scans over time.</p>
</div>`;
}

function htmlDistribution(distribution) {
  const table = (title, data, labels) => {
    const rows = Object.entries(data)
      .map(([key, count]) => `<tr><td>${esc(labels[key] || key)}</td><td class="num">${esc(count)}</td></tr>`)
      .join("");

    return `<div class="card"><h3>${esc(title)}</h3><table><tbody>${rows}</tbody></table></div>`;
  };

  return `<div class="grid">
${table("By severity", distribution.severity, SEVERITY_LABELS)}
${table("By type", distribution.kind, { confirmed: "Confirmed", potential: "Potential" })}
${table("By category", distribution.category, CATEGORY_LABELS)}
</div>`;
}

function htmlRecommendations(score) {
  const items = score && score.recommendations ? score.recommendations : [];

  if (items.length === 0) {
    return `<p>Nothing to improve here. No findings were reported.</p>`;
  }

  return `<p class="muted">The estimated gain is calculated by scoring the code again without that group of problems.</p>
<ol>${items
    .map(
      (item) =>
        `<li><strong>${esc(item.title)}</strong>${item.gain > 0 ? ` <span class="badge b-confirmed">+${esc(item.gain)} points</span>` : ""}<br><span class="muted">${esc(item.detail)}</span></li>`
    )
    .join("")}</ol>`;
}

function htmlAi(ai) {
  const prevention =
    ai.prevention && ai.prevention.length
      ? `<h4>How to prevent it</h4><ul>${ai.prevention.map((tip) => `<li>${esc(tip)}</li>`).join("")}</ul>`
      : "";

  return `<div class="ai">
<p class="ai-title">AI explanation <span class="muted">(written by ${esc(ai.model || "an AI model")}, can contain mistakes)</span></p>
<h4>In simple words</h4><p>${esc(ai.explanation)}</p>
<h4>Why it happens</h4><p>${esc(ai.cause)}</p>
<h4>Possible impact</h4><p>${esc(ai.impact)}</p>
<h4>How to fix it</h4><p>${esc(ai.solution)}</p>
${ai.correctedCode ? `<h4>Corrected code example</h4><pre>${esc(ai.correctedCode)}</pre>` : ""}
${prevention}
</div>`;
}

function htmlFinding(finding) {
  const position =
    finding.endLine > finding.line
      ? `Lines ${finding.line}-${finding.endLine}`
      : `Line ${finding.line}`;

  return `<article class="card finding sev-${esc(finding.severity)}">
<h3>${esc(finding.title)}</h3>
<p><span class="badge b-${esc(finding.severity)}">${esc(SEVERITY_LABELS[finding.severity] || finding.severity)}</span> <span class="badge b-${esc(finding.kind)}">${esc(finding.kind)}</span></p>
<p class="meta">${esc(position)} · rule <code>${esc(finding.ruleId)}</code> · ${esc(CATEGORY_LABELS[finding.category] || finding.category)}</p>
<p>${esc(finding.message)}</p>
${finding.evidence ? `<pre>${esc(finding.evidence)}</pre>` : ""}
<p class="muted">${esc(finding.explanation)}</p>
${finding.kind === "potential" ? `<p class="note">Potential issue: this is a pattern-based warning. Please review the code yourself to confirm whether it is a real problem.</p>` : ""}
${finding.ai ? htmlAi(finding.ai) : ""}
</article>`;
}

function renderHtml(data) {
  const { scan, score, metrics, analyzers, findings, distribution } = data;

  const metricRows = [
    ["Lines of code", metrics.linesOfCode],
    ["Total lines", metrics.totalLines],
    ["Functions", metrics.functionCount],
    ["Highest complexity", metrics.maxComplexity],
    ["Average complexity", metrics.averageComplexity],
    ["Duplicate blocks", metrics.duplicateBlocks],
    ["Duplicated lines", metrics.duplicatedLines],
  ]
    .map(([label, value]) => `<tr><td>${esc(label)}</td><td class="num">${esc(value ?? 0)}</td></tr>`)
    .join("");

  const analyzerList = analyzers
    .map(
      (item) =>
        `<li>${esc(item.name)} ${esc(item.version)}: ${esc(item.status === "ok" ? "ok" : "failed")}</li>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>CodeSentinel report - ${esc(scan.fileName)}</title>
<style>${CSS}</style>
</head>
<body>
<main>
<p class="banner no-print">To save this report as a PDF, press Ctrl + P and choose "Save as PDF".</p>
<h1>CodeSentinel analysis report</h1>
<p class="muted">${esc(scan.fileName)} · ${esc(scan.language)} · version ${esc(scan.version)}</p>

<div class="card">
<table><tbody>
<tr><td>File</td><td>${esc(scan.fileName)}</td></tr>
<tr><td>Language</td><td>${esc(scan.language)}</td></tr>
<tr><td>Version</td><td>${esc(scan.version)}</td></tr>
<tr><td>Scanned</td><td>${esc(formatDate(scan.createdAt))}</td></tr>
<tr><td>Scan id</td><td class="num">${esc(scan.id)}</td></tr>
<tr><td>Report created</td><td>${esc(formatDate(data.generatedAt))}</td></tr>
<tr><td>Total findings</td><td class="num">${esc(findings.length)}</td></tr>
</tbody></table>
</div>

<h2>Quality score</h2>
${htmlScore(score)}

<h2>Issue distribution</h2>
${htmlDistribution(distribution)}

<h2>Improvement recommendations</h2>
${htmlRecommendations(score)}

<h2>Code metrics</h2>
<div class="card"><table><tbody>${metricRows}</tbody></table></div>

<h2>Analyzers used</h2>
<ul>${analyzerList}</ul>

<h2>Findings</h2>
${
  findings.length === 0
    ? `<p>No issues were found by the analyzers. This does not guarantee that the code has no bugs.</p>`
    : findings.map(htmlFinding).join("\n")
}

<h2>Limitations</h2>
<ul>${LIMITATIONS.map((text) => `<li>${esc(text)}</li>`).join("")}</ul>

<footer>Created by CodeSentinel.</footer>
</main>
</body>
</html>
`;
}

// ----- Markdown report -----
function mdScore(score) {
  if (!score) {
    return "This scan has no quality score (it was created before scoring existed). Scan the code again to get one.";
  }

  const lines = [
    `**${mdText(score.total)} / 100** (${mdText(score.rating)})`,
    "",
    "| Part | Points | Details |",
    "|---|---:|---|",
    ...(score.components || []).map(
      (part) =>
        `| ${mdText(part.label)} | ${mdText(part.score)} / ${mdText(part.max)} | ${mdText(part.details)} |`
    ),
  ];

  if (score.cap && score.cap.applied) {
    lines.push(`| Score limit | ${mdText(score.adjustment)} | ${mdText(score.cap.reason)} |`);
  }

  lines.push(
    "",
    "> This score is made for CodeSentinel. It is not an industry-standard metric, so use it to compare your own scans over time."
  );

  return lines.join("\n");
}

function mdDistribution(distribution) {
  const table = (title, data, labels) =>
    [
      `**${title}**`,
      "",
      "| Name | Count |",
      "|---|---:|",
      ...Object.entries(data).map(([key, count]) => `| ${mdText(labels[key] || key)} | ${count} |`),
    ].join("\n");

  return [
    table("By severity", distribution.severity, SEVERITY_LABELS),
    table("By type", distribution.kind, { confirmed: "Confirmed", potential: "Potential" }),
    table("By category", distribution.category, CATEGORY_LABELS),
  ].join("\n\n");
}

function mdRecommendations(score) {
  const items = score && score.recommendations ? score.recommendations : [];

  if (items.length === 0) return "Nothing to improve here. No findings were reported.";

  return [
    "The estimated gain is calculated by scoring the code again without that group of problems.",
    "",
    ...items.map(
      (item, index) =>
        `${index + 1}. **${mdText(item.title)}**${item.gain > 0 ? ` (+${item.gain} points)` : ""}: ${mdText(item.detail)}`
    ),
  ].join("\n");
}

function mdAi(ai) {
  const lines = [
    `> **AI explanation** (written by ${mdText(ai.model || "an AI model")}, can contain mistakes)`,
    "",
    `**In simple words:** ${mdText(ai.explanation)}`,
    "",
    `**Why it happens:** ${mdText(ai.cause)}`,
    "",
    `**Possible impact:** ${mdText(ai.impact)}`,
    "",
    `**How to fix it:** ${mdText(ai.solution)}`,
  ];

  if (ai.correctedCode) {
    lines.push("", "**Corrected code example:**", "", fence(ai.correctedCode));
  }

  if (ai.prevention && ai.prevention.length) {
    lines.push("", "**How to prevent it:**", "", ...ai.prevention.map((tip) => `- ${mdText(tip)}`));
  }

  return lines.join("\n");
}

function mdFinding(finding, index) {
  const position =
    finding.endLine > finding.line
      ? `Lines ${finding.line}-${finding.endLine}`
      : `Line ${finding.line}`;

  const lines = [
    `### ${index + 1}. ${mdText(finding.title)}`,
    "",
    `**${mdText(SEVERITY_LABELS[finding.severity] || finding.severity)}**, ${mdText(finding.kind)} · ${position} · rule ${mdCode(finding.ruleId)} · ${mdText(CATEGORY_LABELS[finding.category] || finding.category)}`,
    "",
    mdText(finding.message),
  ];

  if (finding.evidence) lines.push("", fence(finding.evidence));

  lines.push("", `_${mdText(finding.explanation)}_`);

  if (finding.kind === "potential") {
    lines.push(
      "",
      "> Potential issue: this is a pattern-based warning. Please review the code yourself to confirm whether it is a real problem."
    );
  }

  if (finding.ai) lines.push("", mdAi(finding.ai));

  return lines.join("\n");
}

function renderMarkdown(data) {
  const { scan, score, metrics, analyzers, findings, distribution } = data;

  const parts = [
    "# CodeSentinel analysis report",
    "",
    "| Item | Value |",
    "|---|---|",
    `| File | ${mdText(scan.fileName)} |`,
    `| Language | ${mdText(scan.language)} |`,
    `| Version | ${scan.version} |`,
    `| Scanned | ${mdText(formatDate(scan.createdAt))} |`,
    `| Scan id | ${mdCode(scan.id)} |`,
    `| Report created | ${mdText(formatDate(data.generatedAt))} |`,
    `| Total findings | ${findings.length} |`,
    "",
    "## Quality score",
    "",
    mdScore(score),
    "",
    "## Issue distribution",
    "",
    mdDistribution(distribution),
    "",
    "## Improvement recommendations",
    "",
    mdRecommendations(score),
    "",
    "## Code metrics",
    "",
    "| Metric | Value |",
    "|---|---:|",
    `| Lines of code | ${metrics.linesOfCode ?? 0} |`,
    `| Total lines | ${metrics.totalLines ?? 0} |`,
    `| Functions | ${metrics.functionCount ?? 0} |`,
    `| Highest complexity | ${metrics.maxComplexity ?? 0} |`,
    `| Average complexity | ${metrics.averageComplexity ?? 0} |`,
    `| Duplicate blocks | ${metrics.duplicateBlocks ?? 0} |`,
    `| Duplicated lines | ${metrics.duplicatedLines ?? 0} |`,
    "",
    "## Analyzers used",
    "",
    ...analyzers.map(
      (item) => `- ${mdText(item.name)} ${mdText(item.version)}: ${item.status === "ok" ? "ok" : "failed"}`
    ),
    "",
    "## Findings",
    "",
    findings.length === 0
      ? "No issues were found by the analyzers. This does not guarantee that the code has no bugs."
      : findings.map(mdFinding).join("\n\n"),
    "",
    "## Limitations",
    "",
    ...LIMITATIONS.map((text) => `- ${mdText(text)}`),
    "",
    "_Created by CodeSentinel._",
    "",
  ];

  return parts.join("\n");
}

module.exports = {
  buildReportData,
  renderHtml,
  renderMarkdown,
  reportFileName,
  esc,
  fence,
  plural,
};