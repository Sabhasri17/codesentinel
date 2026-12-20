const Scan = require("../models/Scan");
const Finding = require("../models/Finding");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const {
  buildReportData,
  renderHtml,
  renderMarkdown,
  reportFileName,
} = require("../services/reports");

const FORMATS = {
  html: { type: "text/html; charset=utf-8", render: renderHtml },
  md: { type: "text/markdown; charset=utf-8", render: renderMarkdown },
};

// GET /api/scans/:id/report?format=html|md
const getReport = asyncHandler(async (req, res) => {
  const format = req.query.format || "html";

  // Only the owner can download the report
  const scan = await Scan.findOne({ _id: req.params.id, user: req.user._id });

  if (!scan) {
    throw new AppError("Scan not found.", 404);
  }

  const findings = await Finding.find({ scan: scan._id, user: req.user._id })
    .sort({ line: 1, column: 1 })
    .lean();

  const data = buildReportData(scan.toObject(), findings);
  const { type, render } = FORMATS[format];

  res.set({
    "Content-Type": type,
    "Content-Disposition": `attachment; filename="${reportFileName(scan, format)}"`,
    "X-Content-Type-Options": "nosniff",
    // A report may never load scripts, images or anything from outside
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    "Cache-Control": "no-store",
  });

  res.send(render(data));
});

module.exports = { getReport };