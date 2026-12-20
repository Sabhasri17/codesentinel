const mongoose = require("mongoose");

const projectSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      required: [true, "Project name is required"],
      trim: true,
      minlength: [2, "Project name must be at least 2 characters"],
      maxlength: [60, "Project name must be at most 60 characters"],
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: [300, "Description must be at most 300 characters"],
    },
    // The name in lower case. It is used to find duplicates (Shop and shop are the same).
    nameKey: { type: String, select: false },
  },
  { timestamps: true }
);

projectSchema.pre("validate", function setNameKey() {
  if (typeof this.name === "string") {
    this.nameKey = this.name.trim().toLowerCase();
  }
});

// One user cannot have two projects with the same name
projectSchema.index({ user: 1, nameKey: 1 }, { unique: true });

projectSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.__v;
    delete ret.nameKey;
    return ret;
  },
});

module.exports = mongoose.model("Project", projectSchema);