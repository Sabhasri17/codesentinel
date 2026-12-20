const Scan = require("../../models/Scan");
const Finding = require("../../models/Finding");

// Saves a scan and its findings together.
// If "parent" is given, the new scan becomes the next version of that scan
// and it stays in the same project.
async function persistScan({
  userId,
  fileName,
  language,
  code,
  result,
  score,
  parent = null,
  project = null,
}) {
  const scan = await Scan.create({
    user: userId,
    project: parent ? parent.project || null : project,
    fileName,
    language,
    code,
    summary: result.summary,
    metrics: result.metrics,
    analyzers: result.analyzers,
    score,
    parentScan: parent ? parent._id : null,
    rootScan: parent ? parent.rootScan || parent._id : null,
    version: parent ? (parent.version || 1) + 1 : 1,
  });

  let findings = [];

  try {
    if (result.findings.length > 0) {
      findings = await Finding.insertMany(
        result.findings.map((item) => ({
          ...item,
          scan: scan._id,
          user: userId,
        }))
      );
    }
  } catch (error) {
    // Do not leave a scan without its findings
    await Scan.deleteOne({ _id: scan._id });
    throw error;
  }

  return { scan, findings };
}

module.exports = { persistScan };