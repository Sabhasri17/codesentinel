const DEFAULT_EXTENSIONS = { javascript: ".js" };

// Keeps only a safe file name (no folders, no strange characters)
function sanitizeFileName(name, language) {
  const fallback = `untitled${DEFAULT_EXTENSIONS[language] || ".txt"}`;

  if (typeof name !== "string") return fallback;

  const base = name.replace(/\\/g, "/").split("/").pop().trim();
  const clean = base.replace(/[^\w.\- ]/g, "_").slice(0, 100);

  if (!clean || clean === "." || clean === "..") return fallback;

  return clean;
}

module.exports = sanitizeFileName;