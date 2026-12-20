const fs = require("fs");
const path = require("path");
const request = require("supertest");
const mongoose = require("mongoose");
const app = require("../src/app");
const User = require("../src/models/User");
const { connectTestDatabase, clearDatabase, closeDatabase } = require("./helpers/database");
const { registerUser, auth, createScan } = require("./helpers/testUtils");

let user;

beforeAll(async () => {
  await connectTestDatabase();
  await clearDatabase();
  user = await registerUser(app);
});

afterAll(async () => {
  await clearDatabase();
  await closeDatabase();
});

describe("secure HTTP headers", () => {
  test("helmet headers are set and the server does not announce Express", async () => {
    const response = await request(app).get("/");

    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["content-security-policy"]).toBeDefined();
    expect(response.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("CORS", () => {
  test("the allowed origin is accepted", async () => {
    const response = await request(app).get("/").set("Origin", "http://localhost:5173");

    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  test("another origin does not get permission", async () => {
    const response = await request(app).get("/").set("Origin", "http://evil.example");

    expect(response.headers["access-control-allow-origin"]).not.toBe("http://evil.example");
    expect(response.headers["access-control-allow-origin"]).not.toBe("*");
  });

  test("a preflight request from another origin gets no permission", async () => {
    const response = await request(app)
      .options("/api/scans")
      .set("Origin", "http://evil.example")
      .set("Access-Control-Request-Method", "POST");

    expect(response.headers["access-control-allow-origin"]).not.toBe("http://evil.example");
  });
});

describe("passwords", () => {
  test("no response ever contains the password or its hash", async () => {
    const email = "leak-check@example.com";
    const register = await request(app)
      .post("/api/auth/register")
      .send({ name: "Leak Check", email, password: "Sentinel123" });
    const login = await request(app)
      .post("/api/auth/login")
      .send({ email, password: "Sentinel123" });
    const me = await request(app).get("/api/auth/me").set(auth(login.body.token));

    for (const response of [register, login, me]) {
      const text = JSON.stringify(response.body);
      expect(text).not.toContain("Sentinel123");
      expect(text).not.toMatch(/\$2[abxy]\$/);
    }
  });

  test("the saved password is hashed", async () => {
    const saved = await User.findOne({ email: user.email }).select("+password");

    expect(saved.password).toMatch(/^\$2[abxy]\$/);
    expect(saved.password).not.toContain(user.password);
  });
});

describe("injection attempts", () => {
  test("operator objects cannot bypass login (400)", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: { $ne: null }, password: { $ne: null } });

    expect(response.status).toBe(400);
    expect(response.body.token).toBeUndefined();
  });

    test("operator objects in the body or in compare are rejected (400)", async () => {
    const id = new mongoose.Types.ObjectId().toString();

    const register = await request(app)
      .post("/api/auth/register")
      .send({ name: "Hacker", email: { $gt: "" }, password: "Sentinel123" });
    const scan = await request(app)
      .post("/api/scans")
      .set(auth(user.token))
      .send({ code: { $gt: "" } });
    const compare = await request(app)
      .get(`/api/scans/compare?from[$ne]=1&to=${id}`)
      .set(auth(user.token));

    expect(register.status).toBe(400);
    expect(scan.status).toBe(400);
    expect(compare.status).toBe(400);
  });

  test("an operator in the search query cannot reveal another user's scans", async () => {
    const stranger = await registerUser(app);
    await createScan(app, stranger.token, "export const secret = 1;\n", "stranger.js");
    await createScan(app, user.token, "export const mine = 1;\n", "mine.js");

    // Express 5 reads "search[$ne]" as a plain key, so it never becomes a MongoDB operator
    const response = await request(app)
      .get("/api/scans?search[$ne]=x")
      .set(auth(user.token));

    expect(response.status).toBe(200);
    expect(response.body.scans.length).toBeGreaterThan(0);
    expect(response.body.scans.every((item) => item.user === user.user._id)).toBe(true);
    expect(response.body.scans.map((item) => item.fileName)).not.toContain("stranger.js");
  });

  test("a user id or role in the registration body is ignored", async () => {
    const { response } = await registerUser(app, {
      role: "admin",
      _id: new mongoose.Types.ObjectId().toString(),
    });

    expect(response.body.user.role).toBe("user");
  });
});

describe("uploaded code is never executed", () => {
  test("code that tries to write a file or change the server is only analyzed", async () => {
    const marker = path.join(process.cwd(), "codesentinel-pwned.txt");

    const response = await createScan(
      app,
      user.token,
      [
        'require("fs").writeFileSync("codesentinel-pwned.txt", "pwned");',
        'process.env.CS_PWNED = "yes";',
        "globalThis.__cs_pwned = true;",
      ].join("\n")
    );

    expect(response.status).toBe(201);
    expect(fs.existsSync(marker)).toBe(false);
    expect(process.env.CS_PWNED).toBeUndefined();
    expect(globalThis.__cs_pwned).toBeUndefined();
  });

  test("a script in the file name is made harmless", async () => {
    const response = await createScan(
      app,
      user.token,
      "export const a = 1;\n",
      "<img src=x onerror=alert(1)>.js"
    );

    expect(response.status).toBe(201);
    expect(response.body.scan.fileName).not.toMatch(/[<>()]/);
  });
});

describe("input limits and errors", () => {
  test("a request body above 1 MB is refused (413)", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "a@example.com", password: "x".repeat(1100000) });

    expect(response.status).toBe(413);
  });

  test("broken JSON gives 400, not a crash", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "application/json")
      .send("{bad json");

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  test("an unknown route gives a JSON 404", async () => {
    const response = await request(app).get("/api/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });

  test("the stack trace is hidden in production", async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";

    try {
      const response = await request(app).get("/api/does-not-exist");

      expect(response.status).toBe(404);
      expect(response.body.stack).toBeUndefined();
    } finally {
      process.env.NODE_ENV = previous;
    }
  });

  test("an invalid id is a 400, not a server error", async () => {
    const response = await request(app)
      .get("/api/scans/%24%7Bbad%7D")
      .set(auth(user.token));

    expect(response.status).toBe(400);
  });
});