const env = require("../../config/env");
const AppError = require("../../utils/AppError");
const { SYSTEM_PROMPT, buildUserPrompt } = require("./prompts");
const { parseExplanation } = require("./validateExplanation");

// Each provider is a small file with one function: askModel({ system, user }).
// They load only when needed. To add a new provider, add a line here.
const PROVIDERS = {
  anthropic: () => require("./anthropicProvider"),
  gemini: () => require("./geminiProvider"),
};

const CONTEXT_LINES = 3; // lines shown before and after the finding
const MAX_SNIPPET_LINES = 25;

// Takes a few lines around the finding. Lines are numbered, the first one is marked.
function buildSnippet(code, finding) {
  const lines = code.split(/\r\n|\r|\n/);
  const lastLine = Math.max(finding.line, finding.endLine || finding.line);
  const start = Math.max(1, finding.line - CONTEXT_LINES);
  const end = Math.min(
    lines.length,
    lastLine + CONTEXT_LINES,
    start + MAX_SNIPPET_LINES - 1
  );

  const output = [];

  for (let number = start; number <= end; number++) {
    const marker = number === finding.line ? ">" : " ";
    const text = (lines[number - 1] || "").slice(0, 200);
    output.push(`${marker}${String(number).padStart(4)}| ${text}`);
  }

  return output.join("\n").slice(0, 4000);
}

function getProvider() {
  const load = PROVIDERS[env.aiProvider];

  if (!load) {
    throw new AppError(
      `Unknown AI_PROVIDER "${env.aiProvider}". Use: ${Object.keys(PROVIDERS).join(", ")}.`,
      503
    );
  }

  return load();
}

async function explainFinding(finding, code) {
  const { askModel } = getProvider();
  const prompt = buildUserPrompt(finding, buildSnippet(code, finding));

  // Try at most twice, but only retry when the answer had a bad format
  for (let attempt = 1; attempt <= 2; attempt++) {
    const answer = await askModel({ system: SYSTEM_PROMPT, user: prompt });

    try {
      return {
        ...parseExplanation(answer),
        model: env.aiModel,
        generatedAt: new Date(),
      };
    } catch (error) {
      console.warn(`AI answer rejected (attempt ${attempt}): ${error.message}`);
    }
  }

  throw new AppError(
    "The AI answer was not in the expected format. Please try again.",
    502
  );
}

module.exports = { explainFinding };