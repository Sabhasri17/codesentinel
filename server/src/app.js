const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const { rateLimit } = require("express-rate-limit");

const env = require("./config/env");
const healthRoutes = require("./routes/healthRoutes");
const authRoutes = require("./routes/authRoutes");
const scanRoutes = require("./routes/scanRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const projectRoutes = require("./routes/projectRoutes");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();

// Behind a host such as Render, the real address of a visitor is in a header.
// Without this, every visitor would look the same to the rate limits.
if (env.trustProxy > 0) {
  app.set("trust proxy", env.trustProxy);
}

// 1. Secure HTTP headers
app.use(helmet());

// 2. Only allow our React app to call this API
app.use(
  cors({
    origin: env.clientUrls,
    credentials: true,
  })
);

// 3. Read JSON bodies (limit size to protect the server)
app.use(express.json({ limit: "1mb" }));

// 4. Log each request while developing
if (env.nodeEnv === "development") {
  app.use(morgan("dev"));
} else if (env.nodeEnv === "production") {
  app.use(morgan("tiny"));
}

// 5. General rate limit (default: 200 requests per 15 minutes from one IP)
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.apiRateLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many requests. Please try again later." },
  })
);

// 5b. Stricter limit for login and register (stops password guessing)
app.use(
  "/api/auth",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.authRateLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many login attempts. Please try again after 15 minutes.",
    },
  })
);

// 5c. Scans use CPU, so limit them too (default: 30 per minute)
app.use(
  "/api/scans",
  rateLimit({
    windowMs: 60 * 1000,
    limit: env.scanRateLimit,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many scan requests. Please wait a minute and try again.",
    },
  })
);

// 6. Routes
app.get("/", (req, res) => {
  res.json({ name: "CodeSentinel API", status: "running" });
});

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/scans", scanRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/projects", projectRoutes);

// 7. Error handling (must always be LAST)
app.use(notFound);
app.use(errorHandler);

module.exports = app;