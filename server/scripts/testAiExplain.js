const env = require("../src/config/env");
const { explainFinding } = require("../src/services/ai");

async function main() {
  if (!env.aiEnabled) {
    console.error(
      "AI is not enabled. Check AI_PROVIDER, the API key and AI_MODEL in server/.env"
    );
    process.exit(1);
  }

  console.log(`Provider: ${env.aiProvider}, model: ${env.aiModel}`);
  console.log("Asking the AI...\n");

  const code = "const result = eval(userInput);\nconsole.log(result);\n";

  // A sample finding, like the ones the analyzer creates
  const finding = {
    ruleId: "no-eval",
    title: "Use of eval()",
    severity: "critical",
    kind: "confirmed",
    category: "security",
    fileName: "demo.js",
    line: 1,
    endLine: 1,
    message: "eval can be harmful.",
    explanation:
      "eval() runs text as code. If any part of that text comes from a user, an attacker can run their own code.",
  };

  try {
    const result = await explainFinding(finding, code);
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("Failed:", error.message);
    process.exit(1);
  }
}

main();