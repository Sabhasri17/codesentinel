const path = require("path");
const dotenv = require("dotenv");

// Load the .env file that sits inside the /server folder
dotenv.config({ path: path.join(__dirname, "../../.env") });

const clean = (value) => (value || "").trim();

const nodeEnv = clean(process.env.NODE_ENV) || "development";
const isProduction = nodeEnv === "production";

// A positive number from .env, or the fallback
const numberOr = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

// ----- Settings the app cannot work without -----
// In production the address of the website is required too, because the
// default (localhost) would block the real website.
const requiredVariables = ["MONGODB_URI", "JWT_SECRET"];
if (isProduction) requiredVariables.push("CLIENT_URL");

const missing = requiredVariables.filter((name) => !clean(process.env[name]));

if (missing.length > 0) {
  console.error(
    `Missing required environment variable(s): ${missing.join(", ")}`
  );
  console.error("Please check your server/.env file (or the settings of your host).");
  process.exit(1);
}

// A short secret is easy to guess, so we refuse to start with one
if (process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET is too short. Use at least 32 characters.");
  process.exit(1);
}

// ----- Website addresses allowed by CORS -----
// CLIENT_URL can hold one address or several, separated by commas.
// A "/" at the end is removed, because the browser never sends it.
const clientUrls = (clean(process.env.CLIENT_URL) || "http://localhost:5173")
  .split(",")
  .map((url) => url.trim().replace(/\/+$/, ""))
  .filter(Boolean);

for (const url of clientUrls) {
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("not http");
  } catch {
    console.error(`CLIENT_URL has an address that is not valid: "${url}"`);
    process.exit(1);
  }
}

// How many proxies stand in front of the server (a host such as Render is one).
// The rate limits need this to see the real address of each visitor.
const trustProxyText = clean(process.env.TRUST_PROXY);
const trustProxy =
  trustProxyText === ""
    ? isProduction
      ? 1
      : 0
    : Math.max(0, Math.floor(Number(trustProxyText)) || 0);

// ----- AI settings (optional: without a key the app works, AI is just off) -----
const anthropicApiKey = clean(process.env.ANTHROPIC_API_KEY);
const geminiApiKey = clean(process.env.GEMINI_API_KEY);

// Which provider to use. If not set, pick the one that has a key.
let aiProvider = clean(process.env.AI_PROVIDER).toLowerCase();
if (!aiProvider) {
  aiProvider = geminiApiKey ? "gemini" : anthropicApiKey ? "anthropic" : "";
}

const keyByProvider = { anthropic: anthropicApiKey, gemini: geminiApiKey };
const defaultModelByProvider = { anthropic: "claude-haiku-5-5", gemini: "" };

const aiModel =
  clean(process.env.AI_MODEL) || defaultModelByProvider[aiProvider] || "";

// AI is on only when the provider is known and both key and model are set
const aiEnabled = Boolean(keyByProvider[aiProvider] && aiModel);

// Export all settings as one clean object
module.exports = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv,
  isProduction,
  mongoUri: process.env.MONGODB_URI,
  clientUrl: clientUrls[0],
  clientUrls,
  trustProxy,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",

  aiProvider,
  aiEnabled,
  aiModel,
  aiTimeoutMs: numberOr(process.env.AI_TIMEOUT_MS, 30000),
  anthropicApiKey,
  geminiApiKey,

  // Rate limits (requests per window). The defaults are used in normal runs.
  apiRateLimit: numberOr(process.env.API_RATE_LIMIT, 200), // per 15 minutes
  authRateLimit: numberOr(
    process.env.AUTH_RATE_LIMIT,
    isProduction ? 20 : 100
  ), // per 15 minutes
  scanRateLimit: numberOr(process.env.SCAN_RATE_LIMIT, 30), // per minute
};