// These settings must be set BEFORE the app is loaded
process.env.CLIENT_URL = "http://localhost:5173, https://codesentinel.example.com/";
process.env.TRUST_PROXY = "1";
process.env.AUTH_RATE_LIMIT = "2";

const path = require("path");
const { spawnSync } = require("child_process");
const request = require("supertest");
const app = require("../src/app");
const { connectTestDatabase, clearDatabase, closeDatabase } = require("./helpers/database");

const SERVER = path.join(__dirname, "..");

// Loads the settings file in a separate process, because it can stop the program
function loadSettings(overrides) {
  const expression =
    "const env = require('./src/config/env');" +
    "console.log(JSON.stringify({ urls: env.clientUrls, proxy: env.trustProxy, production: env.isProduction }))";

  return spawnSync(process.execPath, ["-e", expression], {
    cwd: SERVER,
    encoding: "utf8",
    env: { ...process.env, ...overrides },
  });
}

const readSettings = (result) => JSON.parse(result.stdout.trim().split("\n").pop());

describe("CORS with more than one website address", () => {
  test.each([["http://localhost:5173"], ["https://codesentinel.example.com"]])(
    "allows %s (a / at the end of the setting does not matter)",
    async (origin) => {
      const response = await request(app).get("/").set("Origin", origin);

      expect(response.headers["access-control-allow-origin"]).toBe(origin);
    }
  );

  test("another website does not get permission", async () => {
    const response = await request(app).get("/").set("Origin", "https://evil.example");

    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });
});

describe("behind a proxy", () => {
  beforeAll(async () => {
    await connectTestDatabase();
    await clearDatabase();
  });

  afterAll(async () => {
    await clearDatabase();
    await closeDatabase();
  });

  const login = (address) =>
    request(app)
      .post("/api/auth/login")
      .set("X-Forwarded-For", address)
      .send({ email: "nobody@example.com", password: "WrongPass123" });

  test("the app trusts one proxy", () => {
    expect(app.get("trust proxy")).toBe(1);
  });

  test("every visitor has their own login limit", async () => {
    const statuses = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      statuses.push((await login("10.0.0.1")).status);
    }
    const otherVisitor = (await login("10.0.0.2")).status;

    expect(statuses).toEqual([401, 401, 429]);
    expect(otherVisitor).toBe(401);
  });
});

describe("settings of the server", () => {
  test("production refuses to start without CLIENT_URL", () => {
    const result = loadSettings({ NODE_ENV: "production", CLIENT_URL: "" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("CLIENT_URL");
  });

  test("production with addresses: they are cleaned and one proxy is trusted", () => {
    const result = loadSettings({
      NODE_ENV: "production",
      CLIENT_URL: "https://app.example.com/ , https://www.example.com",
      TRUST_PROXY: "",
    });

    expect(result.status).toBe(0);
    expect(readSettings(result)).toEqual({
      urls: ["https://app.example.com", "https://www.example.com"],
      proxy: 1,
      production: true,
    });
  });

  test("development uses localhost and trusts no proxy", () => {
    const result = loadSettings({ NODE_ENV: "development", CLIENT_URL: "", TRUST_PROXY: "" });

    expect(result.status).toBe(0);
    expect(readSettings(result)).toEqual({
      urls: ["http://localhost:5173"],
      proxy: 0,
      production: false,
    });
  });

  test("TRUST_PROXY can be set by hand", () => {
    const result = loadSettings({
      NODE_ENV: "production",
      CLIENT_URL: "https://app.example.com",
      TRUST_PROXY: "0",
    });

    expect(readSettings(result).proxy).toBe(0);
  });

  test("an address that is not valid stops the server", () => {
    const result = loadSettings({ NODE_ENV: "development", CLIENT_URL: "not a url" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("not valid");
  });

  test("a short JWT secret stops the server", () => {
    const result = loadSettings({ NODE_ENV: "development", JWT_SECRET: "too-short" });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("JWT_SECRET is too short");
  });
});