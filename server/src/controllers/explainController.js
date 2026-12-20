const env = require("../config/env");
const Scan = require("../models/Scan");
const Finding = require("../models/Finding");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const { explainFinding } = require("../services/ai");

// POST /api/scans/:id/explain   body: { findingIds: [...], regenerate?: true }
const explainScan = asyncHandler(async (req, res) => {
  if (!env.aiEnabled) {
    throw new AppError(
      "AI explanations are not set up on this server yet. The analyzer explanation for each finding is still available.",
      503
    );
  }

  // The scan must belong to the logged-in user
  const scan = await Scan.findOne({
    _id: req.params.id,
    user: req.user._id,
  }).select("+code");

  if (!scan) {
    throw new AppError("Scan not found.", 404);
  }

  const ids = [...new Set(req.body.findingIds.map(String))];
  const regenerate = req.body.regenerate === true;

  const findings = await Finding.find({
    _id: { $in: ids },
    scan: scan._id,
    user: req.user._id,
  });

  if (findings.length !== ids.length) {
    throw new AppError("One or more findings were not found in this scan.", 404);
  }

  const results = [];
  let firstFailure = null;

  // One by one, so we never send many requests to the AI at the same time
  for (const finding of findings) {
    if (finding.ai && finding.ai.explanation && !regenerate) {
      results.push({ findingId: finding._id, status: "cached", ai: finding.ai });
      continue;
    }

    try {
      finding.ai = await explainFinding(finding, scan.code);
      await finding.save();
      results.push({ findingId: finding._id, status: "generated", ai: finding.ai });
    } catch (error) {
      if (!(error instanceof AppError)) throw error;

      if (!firstFailure) firstFailure = error;
      results.push({
        findingId: finding._id,
        status: "failed",
        error: error.message,
      });
    }
  }

  // If nothing worked, report the problem as an error
  if (firstFailure && results.every((result) => result.status === "failed")) {
    throw firstFailure;
  }

  res.json({ success: true, results });
});

module.exports = { explainScan };