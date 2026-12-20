const request = require("supertest");
const mongoose = require("mongoose");

// The real AI service is replaced by a fake: no request ever leaves this computer
jest.mock("../src/services/ai", () => ({ explainFinding: jest.fn() }));

const { explainFinding } = require("../src/services/ai");
const app = require("../src/app");
const env = require("../src/config/env");
const AppError = require("../src/utils/AppError");
const Finding = require("../src/models/Finding");
const { connectTestDatabase, clearDatabase, closeDatabase } = require("./helpers/database");
const { registerUser, auth, createScan, code } = require("./helpers/testUtils");

const SOURCE = code(
  "const unused = 1;",
  "export function run(input) {",
  "  return eval(input);",
  "}"
);

const fakeExplanation = () => ({
  explanation: "eval runs text as code.",
  cause: "User text is passed to eval.",
  impact: "An attacker could run their own code.",
  solution: "Use JSON.parse instead.",
  correctedCode: "return JSON.parse(input);",
  prevention: ["Never use eval", "Validate input"],
  model: "test-model",
  generatedAt: new Date(),
});

let user;
let other;
let scan;
let evalFinding;
let unusedFinding;

const explain = (scanId, body, token = user.token) =>
  request(app).post(`/api/scans/${scanId}/explain`).set(auth(token)).send(body);

beforeAll(async () => {
  await connectTestDatabase();
  await clearDatabase();
  user = await registerUser(app);
  other = await registerUser(app);

  const created = (await createScan(app, user.token, SOURCE, "explain.js")).body;
  scan = created.scan;
  evalFinding = created.findings.find((item) => item.ruleId === "no-eval");
  unusedFinding = created.findings.find((item) => item.ruleId === "no-unused-vars");
});

afterAll(async () => {
  await clearDatabase();
  await closeDatabase();
});

beforeEach(() => {
  explainFinding.mockReset();
  explainFinding.mockImplementation(async () => fakeExplanation());
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("AI explanations: access and validation", () => {
  test("a token is needed (401)", async () => {
    const response = await request(app)
      .post(`/api/scans/${scan._id}/explain`)
      .send({ findingIds: [evalFinding._id] });

    expect(response.status).toBe(401);
  });

  test("when the AI is not set up, the answer is 503 and the AI is not called", async () => {
    env.aiEnabled = false;

    try {
      const response = await explain(scan._id, { findingIds: [evalFinding._id] });

      expect(response.status).toBe(503);
      expect(response.body.message).toMatch(/not set up/i);
      expect(explainFinding).not.toHaveBeenCalled();
    } finally {
      env.aiEnabled = true;
    }
  });

  test.each([
    ["no list", {}],
    ["an empty list", { findingIds: [] }],
    ["an invalid id", { findingIds: ["abc"] }],
    ["an object instead of an id", { findingIds: [{ $ne: null }] }],
    ["more than 10 ids", { findingIds: Array.from({ length: 11 }, () => new mongoose.Types.ObjectId().toString()) }],
    ["a bad regenerate value", { findingIds: [new mongoose.Types.ObjectId().toString()], regenerate: "maybe" }],
  ])("rejects %s (400)", async (label, body) => {
    const response = await explain(scan._id, body);

    expect(response.status).toBe(400);
    expect(explainFinding).not.toHaveBeenCalled();
  });

  test("a finding that does not belong to the scan is 404", async () => {
    const otherScan = (await createScan(app, user.token, "export const a = eval;\n")).body.scan;
    const response = await explain(otherScan._id, { findingIds: [evalFinding._id] });

    expect(response.status).toBe(404);
    expect(explainFinding).not.toHaveBeenCalled();
  });

  test("another user cannot explain these findings (404)", async () => {
    const response = await explain(scan._id, { findingIds: [evalFinding._id] }, other.token);

    expect(response.status).toBe(404);
    expect(explainFinding).not.toHaveBeenCalled();
  });
});

describe("AI explanations: results", () => {
  test("generates an explanation, saves it, and serves it from the cache next time", async () => {
    const first = await explain(scan._id, { findingIds: [evalFinding._id] });

    expect(first.status).toBe(200);
    expect(first.body.results[0]).toMatchObject({
      findingId: evalFinding._id,
      status: "generated",
    });
    expect(first.body.results[0].ai).toMatchObject({
      explanation: "eval runs text as code.",
      model: "test-model",
    });
    expect(explainFinding).toHaveBeenCalledTimes(1);

    const second = await explain(scan._id, { findingIds: [evalFinding._id] });

    expect(second.body.results[0].status).toBe("cached");
    expect(explainFinding).toHaveBeenCalledTimes(1); // no second AI call

    const saved = await Finding.findById(evalFinding._id);
    expect(saved.ai.explanation).toBe("eval runs text as code.");
  });

  test("regenerate: true asks the AI again", async () => {
    await explain(scan._id, { findingIds: [evalFinding._id] });
    const calls = explainFinding.mock.calls.length;

    const response = await explain(scan._id, {
      findingIds: [evalFinding._id],
      regenerate: true,
    });

    expect(response.body.results[0].status).toBe("generated");
    expect(explainFinding.mock.calls.length).toBe(calls + 1);
  });

  test("the AI explains but never changes what the analyzer found", async () => {
    await explain(scan._id, { findingIds: [evalFinding._id], regenerate: true });

    const after = await Finding.findById(evalFinding._id);

    expect(after).toMatchObject({
      ruleId: "no-eval",
      severity: evalFinding.severity,
      kind: evalFinding.kind,
      category: evalFinding.category,
      line: evalFinding.line,
      fingerprint: evalFinding.fingerprint,
    });
  });

  test("duplicate ids are explained once", async () => {
    await explain(scan._id, { findingIds: [unusedFinding._id], regenerate: true });
    explainFinding.mockClear();

    const response = await explain(scan._id, {
      findingIds: [unusedFinding._id, unusedFinding._id],
      regenerate: true,
    });

    expect(response.body.results).toHaveLength(1);
    expect(explainFinding).toHaveBeenCalledTimes(1);
  });

  test("when the AI fails for every finding, the error is reported and nothing is saved", async () => {
    await Finding.updateOne({ _id: unusedFinding._id }, { $unset: { ai: 1 } });
    explainFinding.mockRejectedValue(new AppError("The free AI limit was reached.", 429));

    const response = await explain(scan._id, { findingIds: [unusedFinding._id] });

    expect(response.status).toBe(429);
    expect(response.body.message).toMatch(/limit/i);

    const saved = await Finding.findById(unusedFinding._id);
    expect(saved.ai).toBeUndefined();
  });

  test("a partial failure still returns the explanations that worked", async () => {
    await Finding.updateMany(
      { _id: { $in: [evalFinding._id, unusedFinding._id] } },
      { $unset: { ai: 1 } }
    );
    explainFinding.mockImplementation(async (finding) => {
      if (finding.ruleId === "no-unused-vars") {
        throw new AppError("The AI answer was not in the expected format.", 502);
      }
      return fakeExplanation();
    });

    const response = await explain(scan._id, {
      findingIds: [evalFinding._id, unusedFinding._id],
    });
    const statuses = Object.fromEntries(
      response.body.results.map((item) => [item.findingId, item.status])
    );

    expect(response.status).toBe(200);
    expect(statuses[evalFinding._id]).toBe("generated");
    expect(statuses[unusedFinding._id]).toBe("failed");
  });

  test("the findings endpoint returns saved explanations", async () => {
    await explain(scan._id, { findingIds: [evalFinding._id], regenerate: true });

    const response = await request(app)
      .get(`/api/scans/${scan._id}/findings`)
      .set(auth(user.token));
    const found = response.body.findings.find((item) => item._id === evalFinding._id);

    expect(found.ai.solution).toBe("Use JSON.parse instead.");
  });
});