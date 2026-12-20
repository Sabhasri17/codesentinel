const fs = require("fs");
const path = require("path");

// The root of the project (the folder that has client, server and sample-code)
const REPO_ROOT = path.join(__dirname, "../../..");

function readSample(relativePath) {
  return fs.readFileSync(path.join(REPO_ROOT, relativePath), "utf8");
}

module.exports = { REPO_ROOT, readSample };