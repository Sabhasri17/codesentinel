const mongoose = require("mongoose");
const {
  MAX_CODE_LENGTH,
  SEVERITIES,
  CATEGORIES,
  KINDS,
} = require("../services/analysis/constants");

const summarySchema = new mongoose.Schema(
  {
    total: { type: Number, default: 0 },
    critical: { type: Number, default: 0 },
    warning: { type: Number, default: 0 },
    suggestion: { type: Number, default: 0 },
    confirmed: { type: Number, default: 0 },
    potential: { type: Number, default: 0 },
    truncated: { type: Boolean, default: false },
  },
  { _id: false }
);

const metricsSchema = new mongoose.Schema(
  {
    totalLines: { type: Number, default: 0 },
    linesOfCode: { type: Number, default: 0 },
    functionCount: { type: Number, default: 0 },
    maxComplexity: { type: Number, default: 0 },
    averageComplexity: { type: Number, default: 0 },
    duplicateBlocks: { type: Number, default: 0 },
    duplicatedLines: { type: Number, default: 0 },
  },
  { _id: false }
);

const analyzerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    version: { type: String, default: "unknown" },
    status: { type: String, enum: ["ok", "failed"], required: true },
    error: { type: String, maxlength: 300 },
  },
  { _id: false }
);

// ----- Code quality score -----
const counts = (keys) =>
  Object.fromEntries(keys.map((key) => [key, { type: Number, default: 0 }]));

const scoreComponentSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    label: { type: String, required: true },
    max: { type: Number, required: true },
    penalty: { type: Number, required: true },
    score: { type: Number, required: true },
    details: { type: String, default: "" },
  },
  { _id: false }
);

const recommendationSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    title: { type: String, required: true },
    detail: { type: String, default: "" },
    gain: { type: Number, default: 0 },
    count: { type: Number, default: 0 },
  },
  { _id: false }
);

const scoreSchema = new mongoose.Schema(
  {
    total: { type: Number, required: true, min: 0, max: 100 },
    beforeCap: { type: Number, default: 0 },
    adjustment: { type: Number, default: 0 },
    rating: { type: String, required: true },
    version: { type: Number, default: 1 },
    components: { type: [scoreComponentSchema], default: [] },
    cap: {
      applied: { type: Boolean, default: false },
      limit: { type: Number, default: 100 },
      reason: { type: String, default: null },
    },
    distribution: {
      severity: counts(SEVERITIES),
      category: counts(CATEGORIES),
      kind: counts(KINDS),
    },
    recommendations: { type: [recommendationSchema], default: [] },
    method: {
      weights: counts(SEVERITIES),
      potentialFactor: { type: Number, default: 0.5 },
      minLines: { type: Number, default: 50 },
      zeroAtDensity: { type: Number, default: 50 },
    },
  },
  { _id: false }
);

const scanSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    // Projects are added in a later phase
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Project",
      default: null,
    },
    // Used later when a scan is a re-scan of an earlier scan
    parentScan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Scan",
      default: null,
    },
        // The first scan of a chain of re-scans (null means this scan is the first one)
    rootScan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Scan",
      default: null,
      index: true,
    },
    // 1 for a first scan, parent version + 1 for every re-scan
    version: { type: Number, default: 1, min: 1 },
    
    fileName: {
      type: String,
      required: [true, "File name is required"],
      trim: true,
      maxlength: 100,
    },
    language: {
      type: String,
      required: [true, "Language is required"],
      enum: ["javascript"] // add more here when new languages are supported
    },
    // "select: false" keeps big code text out of list queries
    code: {
      type: String,
      required: [true, "Code is required"],
      maxlength: MAX_CODE_LENGTH,
      select: false,
    },
    summary: { type: summarySchema, default: () => ({}) },
    metrics: { type: metricsSchema, default: () => ({}) },
    analyzers: { type: [analyzerSchema], default: [] },
    // Older scans (before this phase) have no score until the backfill script runs
    score: { type: scoreSchema, default: undefined },
  },
  { timestamps: true }
);

// Fast "my newest scans" queries
scanSchema.index({ user: 1, createdAt: -1 });

scanSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Scan", scanSchema);