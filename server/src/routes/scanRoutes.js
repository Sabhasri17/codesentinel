const express = require("express");
const { rateLimit } = require("express-rate-limit");
const {
  createScan,
  getScan,
  getScanFindings,
} = require("../controllers/scanController");
const {
  listScans,
  rescanScan,
  compareScans,
  getScanHistory,
} = require("../controllers/historyController");
const { explainScan } = require("../controllers/explainController");
const { getReport } = require("../controllers/reportController");
const { assignScan } = require("../controllers/projectController");
const { protect } = require("../middleware/authMiddleware");
const validate = require("../middleware/validate");
const {
  createScanRules,
  scanIdRules,
  findingsRules,
} = require("../validators/scanValidators");
const {
  rescanRules,
  compareRules,
  listScansRules,
} = require("../validators/historyValidators");
const { explainRules } = require("../validators/explainValidators");
const { reportRules } = require("../validators/reportValidators");
const { assignRules, scanProjectRule } = require("../validators/projectValidators");

const router = express.Router();

// AI calls cost money, so each user gets a limit (30 per 15 minutes)
const explainLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user._id),
  message: {
    success: false,
    message: "You have used many AI explanations. Please try again in a few minutes.",
  },
});

// Every scan route needs a logged-in user
router.use(protect);

router.post("/", createScanRules, scanProjectRule, validate, createScan);
router.get("/", listScansRules, validate, listScans);

// "compare" must come before "/:id", otherwise it would be read as an id
router.get("/compare", compareRules, validate, compareScans);

router.get("/:id", scanIdRules, validate, getScan);
router.get("/:id/findings", findingsRules, validate, getScanFindings);
router.get("/:id/history", scanIdRules, validate, getScanHistory);
router.get("/:id/report", reportRules, validate, getReport);
router.put("/:id/project", assignRules, validate, assignScan);
router.post("/:id/rescan", rescanRules, validate, rescanScan);
router.post("/:id/explain", explainLimiter, explainRules, validate, explainScan);

module.exports = router;