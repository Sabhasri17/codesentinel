const Scan = require("../models/Scan");
const Finding = require("../models/Finding");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const escapeRegex = require("../utils/escapeRegex");
const { analyzeCode } = require("../services/analysis");
const { calculateScore } = require("../services/scoring");
const { buildComparison } = require("../services/comparison");
const { persistScan } = require("../services/scans/persistScan");

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  "score-high": { "score.total": -1, createdAt: -1 },
  "score-low": { "score.total": 1, createdAt: -1 },
};

// GET /api/scans   (search, sort, filters, pages)
const listScans = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Math.min(Number(req.query.limit) || 10, 50);

  const filter = { user: req.user._id };

  if (req.query.search) {
    filter.fileName = { $regex: escapeRegex(req.query.search), $options: "i" };
  }
  if (req.query.language) {
    filter.language = req.query.language;
  }
  if (req.query.project === "none") {
    filter.project = null; // scans that are not in any project
  } else if (req.query.project) {
    filter.project = req.query.project;
  }
  if (String(req.query.critical) === "true") {
    filter["summary.critical"] = { $gt: 0 };
  }

  const sort = SORTS[req.query.sort] || SORTS.newest;

  const [scans, total] = await Promise.all([
    Scan.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("project", "name"),
    Scan.countDocuments(filter),
  ]);

  res.json({
    success: true,
    scans,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

// POST /api/scans/:id/rescan   body: { code }
const rescanScan = asyncHandler(async (req, res) => {
  const parent = await Scan.findOne({
    _id: req.params.id,
    user: req.user._id,
  });

  if (!parent) {
    throw new AppError("Scan not found.", 404);
  }

  // Same language and file name as the earlier scan. The code is only analyzed, never run.
  const result = await analyzeCode({
    code: req.body.code,
    language: parent.language,
    fileName: parent.fileName,
  });

  const score = calculateScore({
    findings: result.findings,
    metrics: result.metrics,
  });

  const previousFindings = await Finding.find({
    scan: parent._id,
    user: req.user._id,
  }).lean();

  const { scan, findings } = await persistScan({
    userId: req.user._id,
    fileName: parent.fileName,
    language: parent.language,
    code: req.body.code,
    result,
    score,
    parent,
  });

  const comparison = buildComparison(
    parent,
    scan,
    previousFindings,
    findings.map((finding) => finding.toObject())
  );

  const scanData = scan.toJSON();
  delete scanData.code;

  res.status(201).json({
    success: true,
    message: "Re-scan completed",
    scan: scanData,
    findings,
    comparison,
  });
});

// GET /api/scans/compare?from=<id>&to=<id>
const compareScans = asyncHandler(async (req, res) => {
  const { from, to } = req.query;

  const scans = await Scan.find({
    _id: { $in: [from, to] },
    user: req.user._id,
  });

  const fromScan = scans.find((scan) => String(scan._id) === from);
  const toScan = scans.find((scan) => String(scan._id) === to);

  if (!fromScan || !toScan) {
    throw new AppError("Scan not found.", 404);
  }

  const [fromFindings, toFindings] = await Promise.all([
    Finding.find({ scan: fromScan._id, user: req.user._id }).lean(),
    Finding.find({ scan: toScan._id, user: req.user._id }).lean(),
  ]);

  res.json({
    success: true,
    comparison: buildComparison(fromScan, toScan, fromFindings, toFindings),
  });
});

// GET /api/scans/:id/history   (all versions of the same file, oldest first)
const getScanHistory = asyncHandler(async (req, res) => {
  const scan = await Scan.findOne({
    _id: req.params.id,
    user: req.user._id,
  }).select("rootScan");

  if (!scan) {
    throw new AppError("Scan not found.", 404);
  }

  const rootId = scan.rootScan || scan._id;

  const scans = await Scan.find({
    user: req.user._id,
    $or: [{ _id: rootId }, { rootScan: rootId }],
  })
    .sort({ createdAt: 1 })
    .select(
      "fileName version parentScan rootScan score.total score.rating summary.total summary.critical createdAt"
    );

  res.json({ success: true, rootId, current: scan._id, scans });
});

module.exports = { listScans, rescanScan, compareScans, getScanHistory };