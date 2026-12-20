const mongoose = require("mongoose");
const connectDB = require("../src/config/db");
const Scan = require("../src/models/Scan");
const Finding = require("../src/models/Finding");
const { calculateScore } = require("../src/services/scoring");

async function main() {
  await connectDB();

  // Scans that do not have a score yet
  const scans = await Scan.find({ score: { $exists: false } });
  console.log(`Scans without a score: ${scans.length}`);

  let done = 0;

  for (const scan of scans) {
    const findings = await Finding.find({ scan: scan._id })
      .select("ruleId severity kind category title")
      .lean();

    const metrics = scan.toObject().metrics;
    const score = calculateScore({ findings, metrics });

    await Scan.updateOne({ _id: scan._id }, { $set: { score } });
    done++;
  }

  console.log(`Scores added: ${done}`);
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error("Backfill failed:", error);
  process.exit(1);
});