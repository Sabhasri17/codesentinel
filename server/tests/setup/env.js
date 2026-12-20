const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "../../.env"), quiet: true });
process.env.DOTENV_CONFIG_QUIET = "true";

process.env.NODE_ENV = "test";

// Tests never touch the real database: they use MONGODB_URI_TEST only
process.env.MONGODB_URI =
  process.env.MONGODB_URI_TEST || "mongodb://127.0.0.1:27017/codesentinel_test";
process.env.JWT_SECRET = "codesentinel-test-secret-with-more-than-32-characters";
process.env.JWT_EXPIRES_IN = "1h";
process.env.CLIENT_URL = "http://localhost:5173";

// A fake AI setup. No real AI request is ever sent in tests.
process.env.AI_PROVIDER = "gemini";
process.env.GEMINI_API_KEY = "test-key-not-real";
process.env.ANTHROPIC_API_KEY = "";
process.env.AI_MODEL = "test-model";

// Very high limits so normal tests are never blocked.
// The rate limit test lowers them for its own file.
process.env.API_RATE_LIMIT = "100000";
process.env.AUTH_RATE_LIMIT = "100000";
process.env.SCAN_RATE_LIMIT = "100000";