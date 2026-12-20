// The limits must be set BEFORE the app is loaded
process.env.AUTH_RATE_LIMIT = "5";
process.env.SCAN_RATE_LIMIT = "5";

const request = require("supertest");
const app = require("../src/app");
const User = require("../src/models/User");
const generateToken = require("../src/utils/generateToken");
const { connectTestDatabase, clearDatabase, closeDatabase } = require("./helpers/database");

beforeAll(async () => {
  await connectTestDatabase();
  await clearDatabase();
});

afterAll(async () => {
  await clearDatabase();
  await closeDatabase();
});

describe("rate limiting", () => {
  test("login attempts are limited (password guessing is slowed down)", async () => {
    const responses = [];

    for (let attempt = 0; attempt < 7; attempt++) {
      responses.push(
        await request(app)
          .post("/api/auth/login")
          .send({ email: "nobody@example.com", password: "WrongPass123" })
      );
    }

    const statuses = responses.map((response) => response.status);

    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses.slice(5)).toEqual([429, 429]);
    expect(responses[5].body.message).toMatch(/too many login attempts/i);
  });

  test("scan requests are limited", async () => {
    // Create the user directly, so this test does not use the (already full) login limit
    const user = await User.create({
      name: "Limit Test",
      email: "limit@example.com",
      password: "Sentinel123",
    });
    const token = generateToken(user._id);

    const statuses = [];

    for (let index = 0; index < 7; index++) {
      const response = await request(app)
        .get("/api/scans")
        .set("Authorization", `Bearer ${token}`);
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses.slice(5)).toEqual([429, 429]);
  });
});