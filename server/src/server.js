const env = require("./config/env");
const connectDB = require("./config/db");
const app = require("./app");

async function startServer() {
  await connectDB();

  app.listen(env.port, () => {
    console.log(`CodeSentinel API running on http://localhost:${env.port}`);
    console.log(`Environment: ${env.nodeEnv}`);
    console.log(
      env.aiEnabled
        ? `AI explanations: enabled (provider: ${env.aiProvider}, model: ${env.aiModel})`
        : "AI explanations: disabled (set AI_PROVIDER, the API key and AI_MODEL in .env)"
    );
  });
}

startServer();

// If a promise fails and nobody handled it, show it and stop safely
process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection:", reason);
  process.exit(1);
});