const Scan = require("../models/Scan");
const asyncHandler = require("../utils/asyncHandler");

const round1 = (number) => Math.round(number * 10) / 10;

// GET /api/dashboard/summary
const getSummary = asyncHandler(async (req, res) => {
  const userId = req.user._id;

  const [totalsRows, recentScans, chartScans] = await Promise.all([
    // Add up the numbers from all of this user's scans
    Scan.aggregate([
      { $match: { user: userId } },
      {
        $group: {
          _id: null,
          totalScans: { $sum: 1 },
          totalIssues: { $sum: "$summary.total" },
          critical: { $sum: "$summary.critical" },
          warning: { $sum: "$summary.warning" },
          suggestion: { $sum: "$summary.suggestion" },
          // $avg ignores scans that have no score yet
          averageScore: { $avg: "$score.total" },
          scoredScans: {
            $sum: { $cond: [{ $isNumber: "$score.total" }, 1, 0] },
          },
        },
      },
    ]),

    // The 5 newest scans (code is hidden by default)
    Scan.find({ user: userId }).sort({ createdAt: -1 }).limit(5),

    // The 10 newest scans, used for the chart
    Scan.find({ user: userId })
      .sort({ createdAt: -1 })
      .limit(10)
      .select("fileName summary score.total createdAt"),
  ]);

  const totals = totalsRows[0] || {
    totalScans: 0,
    totalIssues: 0,
    critical: 0,
    warning: 0,
    suggestion: 0,
    averageScore: null,
    scoredScans: 0,
  };

  res.json({
    success: true,
    totals: {
      totalScans: totals.totalScans,
      totalIssues: totals.totalIssues,
      critical: totals.critical,
      warning: totals.warning,
      suggestion: totals.suggestion,
      scoredScans: totals.scoredScans,
    },
    // Only scans that have a score are averaged
    averageScore:
      totals.scoredScans > 0 && totals.averageScore !== null
        ? round1(totals.averageScore)
        : null,
    recentScans,
    // Oldest first, so the chart reads from left to right
    chart: chartScans.reverse().map((scan) => ({
      id: scan._id,
      fileName: scan.fileName,
      createdAt: scan.createdAt,
      score: scan.score?.total ?? null,
      total: scan.summary.total,
    })),
  });
});

module.exports = { getSummary };