const env = require("../src/config/env");

async function main() {
  if (!env.geminiApiKey) {
    console.error("GEMINI_API_KEY is missing in server/.env");
    process.exit(1);
  }

  const names = [];
  let pageToken = "";

  do {
    const url =
      "https://generativelanguage.googleapis.com/v1beta/models?pageSize=100" +
      (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "");

    const response = await fetch(url, {
      headers: { "x-goog-api-key": env.geminiApiKey },
    });

    if (!response.ok) {
      const details = await response.text();
      console.error(`Request failed (${response.status}):`, details.slice(0, 300));
      process.exit(1);
    }

    const data = await response.json();

    for (const model of data.models || []) {
      const methods = model.supportedGenerationMethods || model.supportedActions || [];

      if (methods.includes("generateContent")) {
        names.push(String(model.name).replace(/^models\//, ""));
      }
    }

    pageToken = data.nextPageToken || "";
  } while (pageToken);

  console.log("Models that support generateContent:\n");
  names.forEach((name) => console.log(`  - ${name}`));

  console.log(
    '\nPick a "flash" or "flash-lite" model and set it in server/.env, for example:'
  );
  console.log("  AI_MODEL=<model name from the list>");
}

main().catch((error) => {
  console.error("Could not list models:", error.message);
  process.exit(1);
});