// Checks the AI answer. Anything that does not match is rejected.
const LIMITS = {
  explanation: 800,
  cause: 600,
  impact: 600,
  solution: 800,
  correctedCode: 2500,
  tip: 250,
  tips: 5,
};

const REQUIRED_TEXT_FIELDS = ["explanation", "cause", "impact", "solution"];

// The AI should send only JSON, but sometimes adds ``` fences or a sentence
function extractJsonText(raw) {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error("empty answer");
  }

  const text = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");

  if (start === -1 || end <= start) {
    throw new Error("no JSON object found");
  }

  return text.slice(start, end + 1);
}

function cleanText(value, field, max) {
  if (typeof value !== "string") {
    throw new Error(`"${field}" must be text`);
  }

  const text = value.trim();

  if (!text) {
    throw new Error(`"${field}" is empty`);
  }

  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

function parseExplanation(raw) {
  let data;

  try {
    data = JSON.parse(extractJsonText(raw));
  } catch (error) {
    throw new Error(`invalid JSON: ${error.message}`);
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("the answer is not a JSON object");
  }

  // We copy ONLY the fields we expect. Any other key is dropped.
  const result = {};

  for (const field of REQUIRED_TEXT_FIELDS) {
    result[field] = cleanText(data[field], field, LIMITS[field]);
  }

  if (data.correctedCode === undefined || data.correctedCode === null) {
    result.correctedCode = "";
  } else if (typeof data.correctedCode === "string") {
    result.correctedCode = data.correctedCode.trim().slice(0, LIMITS.correctedCode);
  } else {
    throw new Error('"correctedCode" must be text');
  }

  if (!Array.isArray(data.prevention)) {
    throw new Error('"prevention" must be a list');
  }

  const tips = data.prevention
    .filter((tip) => typeof tip === "string" && tip.trim())
    .slice(0, LIMITS.tips)
    .map((tip) => cleanText(tip, "prevention", LIMITS.tip));

  if (tips.length === 0) {
    throw new Error("prevention tips are missing");
  }

  result.prevention = tips;

  return result;
}

module.exports = { parseExplanation, LIMITS };