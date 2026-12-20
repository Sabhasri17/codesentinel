const mongoose = require("mongoose");
const {
  SEVERITIES,
  KINDS,
  CATEGORIES,
  SOURCES,
} = require("../services/analysis/constants");

// The AI explanation saved for a finding (optional)
const aiSchema = new mongoose.Schema(
  {
    explanation: { type: String, required: true, maxlength: 1000 },
    cause: { type: String, required: true, maxlength: 1000 },
    impact: { type: String, required: true, maxlength: 1000 },
    solution: { type: String, required: true, maxlength: 1000 },
    correctedCode: { type: String, default: "", maxlength: 3000 },
    prevention: { type: [{ type: String, maxlength: 300 }], default: [] },
    model: { type: String, default: "" },
    generatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const findingSchema = new mongoose.Schema(
  {
    scan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Scan",
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    ruleId: { type: String, required: true },
    source: { type: String, enum: SOURCES, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true, maxlength: 1000 },
    explanation: { type: String, required: true, maxlength: 1000 },
    severity: { type: String, enum: SEVERITIES, required: true },
    kind: { type: String, enum: KINDS, required: true },
    category: { type: String, enum: CATEGORIES, required: true },
    fileName: { type: String, required: true },
    line: { type: Number, required: true, min: 1 },
    column: { type: Number, default: 1, min: 1 },
    endLine: { type: Number, default: 1, min: 1 },
    endColumn: { type: Number, default: 1, min: 1 },
    evidence: { type: String, default: "", maxlength: 600 },
    fingerprint: { type: String, required: true },
    ai: { type: aiSchema, default: undefined },
  },
  { timestamps: true }
);

findingSchema.index({ scan: 1, line: 1 });
findingSchema.index({ user: 1, severity: 1 });

findingSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Finding", findingSchema);