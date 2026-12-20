const Scan = require("../models/Scan");
const Finding = require("../models/Finding");
const Project = require("../models/Project");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const sanitizeFileName = require("../utils/sanitizeFileName");
const { analyzeCode } = require("../services/analysis");
const { calculateScore } = require("../services/scoring");

// POST /api/scans
const createScan = asyncHandler(async (req, res) => {
  const { code, language = "javascript" } = req.body;
  const fileName = sanitizeFileName(req.body.fileName, language);

  // The project (if any) must belong to the logged-in user
  let project = null;
  if (req.body.project) {
    project = await Project.findOne({
      _id: req.body.project,
      user: req.user._id,
    }).select("_id");

    if (!project) {
      throw new AppError("Project not found.", 404);
    }
  }

  // Static analysis only. The code is never executed.
  const result = await analyzeCode({ code, language, fileName });

  // The score is calculated from the real analyzer results
  const score = calculateScore({
    findings: result.findings,
    metrics: result.metrics,
  });

  const scan = await Scan.create({
    user: req.user._id,
    project: project ? project._id : null,
    fileName,
    language,
    code,
    summary: result.summary,
    metrics: result.metrics,
    analyzers: result.analyzers,
    score,
  });

  let findings = [];

  try {
    if (result.findings.length > 0) {
      findings = await Finding.insertMany(
        result.findings.map((item) => ({
          ...item,
          scan: scan._id,
          user: req.user._id,
        }))
      );
    }
  } catch (error) {
    // Do not leave a scan without its findings
    await Scan.deleteOne({ _id: scan._id });
    throw error;
  }

  const scanData = scan.toJSON();
  delete scanData.code; // the response does not need to send the code back

  res.status(201).json({
    success: true,
    message: "Scan completed",
    scan: scanData,
    findings,
  });
});

// GET /api/scans/:id
const getScan = asyncHandler(async (req, res) => {
  const scan = await Scan.findOne({
    _id: req.params.id,
    user: req.user._id,
  })
    .select("+code")
    .populate("project", "name");

  if (!scan) {
    throw new AppError("Scan not found.", 404);
  }

  res.json({ success: true, scan });
});

// GET /api/scans/:id/findings
const getScanFindings = asyncHandler(async (req, res) => {
  const scanExists = await Scan.exists({
    _id: req.params.id,
    user: req.user._id,
  });

  if (!scanExists) {
    throw new AppError("Scan not found.", 404);
  }

  const filter = { scan: req.params.id, user: req.user._id };

  if (req.query.severity) filter.severity = req.query.severity;
  if (req.query.kind) filter.kind = req.query.kind;
  if (req.query.category) filter.category = req.query.category;

  const findings = await Finding.find(filter).sort({ line: 1, column: 1 });

  res.json({ success: true, count: findings.length, findings });
});

module.exports = { createScan, getScan, getScanFindings };