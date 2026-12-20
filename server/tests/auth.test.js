const request = require("supertest");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const app = require("../src/app");
const User = require("../src/models/User");
const { connectTestDatabase, clearDatabase, closeDatabase } = require("./helpers/database");
const { registerUser, auth } = require("./helpers/testUtils");

beforeAll(async () => {
  await connectTestDatabase();
  await clearDatabase();
});

afterAll(async () => {
  await clearDatabase();
  await closeDatabase();
});

describe("registration", () => {
  test("registers a user and returns a token without the password", async () => {
    const { response, email } = await registerUser(app);

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({ email, role: "user" });
    expect(response.body.user.password).toBeUndefined();
  });

  test("stores a bcrypt hash, never the plain password", async () => {
    const { email } = await registerUser(app, { password: "Plain12345" });
    const saved = await User.findOne({ email }).select("+password");

    expect(saved.password).not.toBe("Plain12345");
    expect(saved.password).toMatch(/^\$2[abxy]\$12\$/);
  });

  test("the same email cannot register twice (409)", async () => {
    const { email } = await registerUser(app);
    const second = await registerUser(app, { email });

    expect(second.response.status).toBe(409);
    expect(second.response.body.message).toMatch(/already exists/i);
  });

  test("emails are case-insensitive", async () => {
    await registerUser(app, { email: "MiXeD.Case@Example.com" });
    const login = await request(app)
      .post("/api/auth/login")
      .send({ email: "mixed.case@example.com", password: "Sentinel123" });

    expect(login.status).toBe(200);
  });

  test("a user cannot make themselves admin while registering", async () => {
    const { response } = await registerUser(app, { role: "admin" });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe("user");
  });

  test("invalid data is rejected with the list of problems (400)", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({ name: "S", email: "not-an-email", password: "123" });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Validation failed");
        // A field can fail more than one rule (a short password also has no letter)
    const fields = [...new Set(response.body.errors.map((item) => item.field))].sort();

    expect(fields).toEqual(["email", "name", "password"]);
  });

  test.each([
    ["too short", "abc123"],
    ["no number", "onlyletters"],
    ["no letter", "12345678"],
  ])("a weak password (%s) is rejected", async (label, password) => {
    const { response } = await registerUser(app, { password });

    expect(response.status).toBe(400);
  });
});

describe("login", () => {
  test("logs in with the right password and returns a token", async () => {
    const { email, password } = await registerUser(app);
    const response = await request(app).post("/api/auth/login").send({ email, password });

    expect(response.status).toBe(200);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user.password).toBeUndefined();
  });

  test("a wrong password and an unknown email give the SAME answer", async () => {
    const { email } = await registerUser(app);

    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ email, password: "WrongPass999" });
    const unknownEmail = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.com", password: "WrongPass999" });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
  });

  test("a missing password is rejected (400)", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "someone@example.com" });

    expect(response.status).toBe(400);
  });
});

describe("authentication (/api/auth/me)", () => {
  test("returns the logged-in user", async () => {
    const { token, email } = await registerUser(app);
    const response = await request(app).get("/api/auth/me").set(auth(token));

    expect(response.status).toBe(200);
    expect(response.body.user.email).toBe(email);
    expect(response.body.user.password).toBeUndefined();
  });

  test("no token gives 401", async () => {
    const response = await request(app).get("/api/auth/me");

    expect(response.status).toBe(401);
    expect(response.body.message).toMatch(/not authorized/i);
  });

  test("a header that is not Bearer gives 401", async () => {
    const { token } = await registerUser(app);
    const response = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Token ${token}`);

    expect(response.status).toBe(401);
  });

  test("a changed token gives 401", async () => {
    const { token } = await registerUser(app);
    const changed = `${token.slice(0, -2)}xx`;
    const response = await request(app).get("/api/auth/me").set(auth(changed));

    expect(response.status).toBe(401);
  });

  test("a token signed with another secret gives 401", async () => {
    const { user } = await registerUser(app);
    const fake = jwt.sign({ id: user._id }, "another-secret-another-secret-123456");
    const response = await request(app).get("/api/auth/me").set(auth(fake));

    expect(response.status).toBe(401);
  });

  test("an expired token gives 401", async () => {
    const { user } = await registerUser(app);
    const expired = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: -10 });
    const response = await request(app).get("/api/auth/me").set(auth(expired));

    expect(response.status).toBe(401);
  });

  test("a token of a deleted user gives 401", async () => {
    const { token, user } = await registerUser(app);
    await User.deleteOne({ _id: user._id });
    const response = await request(app).get("/api/auth/me").set(auth(token));

    expect(response.status).toBe(401);
    expect(response.body.message).toMatch(/no longer exists/i);
  });

  test("a token for a random id gives 401", async () => {
    const random = jwt.sign(
      { id: new mongoose.Types.ObjectId().toString() },
      process.env.JWT_SECRET
    );
    const response = await request(app).get("/api/auth/me").set(auth(random));

    expect(response.status).toBe(401);
  });
});