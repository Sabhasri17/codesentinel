const request = require("supertest");

let counter = 0;

// Registers a new user with a unique email and returns the token
async function registerUser(app, overrides = {}) {
  counter += 1;

  const body = {
    name: "Test User",
    email: `user${counter}-${Date.now()}@example.com`,
    password: "Sentinel123",
    ...overrides,
  };

  const response = await request(app).post("/api/auth/register").send(body);

  return {
    token: response.body.token,
    user: response.body.user,
    email: body.email,
    password: body.password,
    response,
  };
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function createScan(app, token, code, fileName = "test.js") {
  return request(app)
    .post("/api/scans")
    .set(auth(token))
    .send({ code, fileName, language: "javascript" });
}

async function rescan(app, token, scanId, code) {
  return request(app)
    .post(`/api/scans/${scanId}/rescan`)
    .set(auth(token))
    .send({ code });
}

// Joins lines into code (so the test code stays easy to read)
const code = (...lines) => `${lines.join("\n")}\n`;

module.exports = { registerUser, auth, createScan, rescan, code };