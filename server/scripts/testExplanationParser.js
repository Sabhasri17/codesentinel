const { parseExplanation } = require("../src/services/ai/validateExplanation");

const good = {
  explanation: "The variable total is never used.",
  cause: "A name was typed wrongly.",
  impact: "The function returns the wrong value.",
  solution: "Return total instead of totl.",
  correctedCode: "return total;",
  prevention: ["Use an editor with linting", "Read error messages"],
};

let failed = 0;

function check(name, condition) {
  console.log(`${condition ? "PASS" : "FAIL"}  ${name}`);
  if (!condition) failed++;
}

function tryParse(raw) {
  try {
    return parseExplanation(raw);
  } catch {
    return null;
  }
}

check("valid JSON is accepted", tryParse(JSON.stringify(good)) !== null);

check(
  "JSON inside ``` fences is accepted",
  tryParse("```json\n" + JSON.stringify(good) + "\n```") !== null
);

check(
  "JSON with a sentence around it is accepted",
  tryParse("Here you go: " + JSON.stringify(good) + " Hope it helps!") !== null
);

const withExtras = tryParse(
  JSON.stringify({
    ...good,
    severity: "low",
    findings: [{ ruleId: "invented-rule", line: 1 }],
  })
);
check(
  "extra keys (invented findings) are dropped",
  withExtras !== null && !("findings" in withExtras) && !("severity" in withExtras)
);

const { cause: removedCause, ...missingCause } = good; // eslint-disable-line no-unused-vars
check("missing field is rejected", tryParse(JSON.stringify(missingCause)) === null);

check("plain text (injection result) is rejected", tryParse("HACKED") === null);

check(
  "prevention as text instead of a list is rejected",
  tryParse(JSON.stringify({ ...good, prevention: "just one tip" })) === null
);

check("JSON array is rejected", tryParse("[1, 2, 3]") === null);

const long = tryParse(JSON.stringify({ ...good, explanation: "x".repeat(5000) }));
check("very long text is shortened", long !== null && long.explanation.length <= 800);

const noCode = tryParse(JSON.stringify({ ...good, correctedCode: "" }));
check("empty correctedCode is allowed", noCode !== null && noCode.correctedCode === "");

console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) failed.`);
process.exit(failed === 0 ? 0 : 1);