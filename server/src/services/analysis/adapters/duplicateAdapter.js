// Finds blocks of code that appear more than once.
// Method: ignore blank lines, comments and lines with only brackets,
// ignore extra spaces, then look for 5 meaningful lines that repeat.
const WINDOW_SIZE = 5;
const MIN_WINDOW_CHARS = 100; // ignore very short, trivial blocks
const LONG_BLOCK_LINES = 10; // blocks this long are reported as a warning

function isMeaningful(trimmed) {
  if (!trimmed) return false;
  if (/^[{}()[\];,]+$/.test(trimmed)) return false;
  if (
    trimmed.startsWith("//") ||
    trimmed.startsWith("/*") ||
    trimmed.startsWith("*")
  ) {
    return false;
  }
  return true;
}

module.exports = {
  name: "duplicate-detector",
  version: "1.0.0",

  async run({ lines }) {
    const entries = [];

    lines.forEach((text, index) => {
      const trimmed = text.trim();
      if (isMeaningful(trimmed)) {
        entries.push({ text: trimmed.replace(/\s+/g, " "), line: index + 1 });
      }
    });

    const windowCount = entries.length - WINDOW_SIZE + 1;
    const seen = new Map(); // window text -> list of start positions
    const duplicateOf = []; // for each window: earlier start position, or -1

    for (let i = 0; i < windowCount; i++) {
      const key = entries
        .slice(i, i + WINDOW_SIZE)
        .map((entry) => entry.text)
        .join("\n");

      if (key.length < MIN_WINDOW_CHARS) {
        duplicateOf.push(-1);
        continue;
      }

      const earlier = seen.get(key) || [];
      const match = earlier.find((j) => j + WINDOW_SIZE <= i); // no overlap
      duplicateOf.push(match === undefined ? -1 : match);

      earlier.push(i);
      seen.set(key, earlier);
    }

    // Join windows that follow each other into one block
    const findings = [];
    let duplicatedLines = 0;
    let i = 0;

    while (i < duplicateOf.length) {
      if (duplicateOf[i] < 0) {
        i++;
        continue;
      }

      let end = i;
      while (
        end + 1 < duplicateOf.length &&
        duplicateOf[end + 1] === duplicateOf[end] + 1
      ) {
        end++;
      }

      const original = duplicateOf[i];
      const length = end - i + WINDOW_SIZE; // meaningful lines in the block

      const startEntry = entries[i];
      const endEntry = entries[i + length - 1];
      const originalStart = entries[original];
      const originalEnd = entries[original + length - 1];

      findings.push({
        ruleId: "cs/duplicate-code",
        source: "duplicate",
        message: `Lines ${startEntry.line}-${endEntry.line} repeat lines ${originalStart.line}-${originalEnd.line} (${length} lines of code).`,
        line: startEntry.line,
        column: 1,
        endLine: endEntry.line,
        endColumn: 1,
        evidence: entries
          .slice(i, i + Math.min(length, 5))
          .map((entry) => entry.text)
          .join("\n"),
        severity: length >= LONG_BLOCK_LINES ? "warning" : undefined,
      });

      duplicatedLines += length;
      i = end + 1;
    }

    return {
      findings,
      metrics: { duplicateBlocks: findings.length, duplicatedLines },
    };
  },
};