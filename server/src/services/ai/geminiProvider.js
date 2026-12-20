const env = require("../../config/env");
const AppError = require("../../utils/AppError");

const BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";

// Sends one question to the model and returns its text answer
async function askModel({ system, user }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.aiTimeoutMs);

  let response;

  try {
    response = await fetch(
      `${BASE_URL}/${encodeURIComponent(env.aiModel)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": env.geminiApiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: {
            responseMimeType: "application/json",
            // Some models "think" first and that uses tokens, so we leave room
            maxOutputTokens: 2048,
          },
        }),
        signal: controller.signal,
      }
    );
  } catch (error) {
    if (error.name === "AbortError") {
      throw new AppError(
        "The AI service took too long to respond. Please try again.",
        504
      );
    }
    console.error("AI network error:", error.message);
    throw new AppError(
      "Could not reach the AI service. Please try again later.",
      502
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    // The real reason is logged here. The user only gets a safe message.
    console.error(`AI API error ${response.status}:`, details.slice(0, 500));

    if (
      response.status === 401 ||
      response.status === 403 ||
      (response.status === 400 && /api key/i.test(details))
    ) {
      throw new AppError(
        "The AI service is not set up correctly (check GEMINI_API_KEY, or the project may not have access to this model).",
        503
      );
    }
    if (response.status === 404) {
      throw new AppError(
        "The AI model was not found or is not available for this key. Run: node scripts/listGeminiModels.js and update AI_MODEL in server/.env.",
        503
      );
    }
    if (response.status === 429) {
      throw new AppError(
        "The free AI limit was reached. Please wait a minute and try again.",
        429
      );
    }

    throw new AppError("The AI service returned an error. Please try again.", 502);
  }

  const data = await response.json();

  if (data.promptFeedback?.blockReason) {
    throw new AppError(
      "The AI service could not answer this request. Please try another finding.",
      502
    );
  }

  const parts = data.candidates?.[0]?.content?.parts || [];

  // Keep only real answer text (skip internal "thought" parts)
  const text = parts
    .filter((part) => typeof part.text === "string" && !part.thought)
    .map((part) => part.text)
    .join("");

  if (!text) {
    throw new AppError("The AI service sent an empty answer. Please try again.", 502);
  }

  return text;
}

module.exports = { askModel };