const request = require("supertest");
const mongoose = require("mongoose");
const app = require("../src/app");
const { connectTestDatabase, clearDatabase, closeDatabase } = require("./helpers/database");
const { registerUser, auth, createScan, code } = require("./helpers/testUtils");

const MIXED = code(
  'const password = "SuperSecret123";',
  "export function run(input) {",
  "  return eval(input);",
  "}",
  "export { password };"
);

let alice;
let bob;

beforeAll(async () => {
  await connectTestDatabase();
  await clearDatabase();
  alice = await registerUser(app);
  bob = await registerUser(app);
});

afterAll(async () => {
  await clearDatabase();
  await closeDatabase();
});

describe("code submission", () => {
  test("every scan route needs a token (401)", async () => {
    const id = new mongoose.Types.ObjectId().toString();

    for (const [method, url] of [
      ["post", "/api/scans"],
      ["get", "/api/scans"],
      ["get", `/api/scans/${id}`],
      ["get", `/api/scans/${id}/findings`],
      ["get", `/api/scans/${id}/history`],
      ["post", `/api/scans/${id}/rescan`],
      ["post", `/api/scans/${id}/explain`],
      ["get", `/api/scans/compare?from=${id}&to=${id}`],
      ["get", "/api/dashboard/summary"],
    ]) {
      const response = await request(app)[method](url).send({});
      expect([method, url, response.status]).toEqual([method, url, 401]);
    }
  });

  test("creates a scan with findings, a score and metrics (201)", async () => {
    const response = await createScan(app, alice.token, MIXED, "mixed.js");

    expect(response.status).toBe(201);

    const { scan, findings } = response.body;

    expect(scan.fileName).toBe("mixed.js");
    expect(scan.user).toBe(alice.user._id);
    expect(scan.code).toBeUndefined(); // the code is not sent back
    expect(scan.summary.total).toBe(findings.length);
    expect(scan.score.total).toBeGreaterThanOrEqual(0);
    expect(scan.score.total).toBeLessThanOrEqual(100);
    expect(scan.metrics.totalLines).toBeGreaterThan(0);
    expect(scan.analyzers.every((item) => item.status === "ok")).toBe(true);
  });

  test("classifies findings: eval is confirmed, the secret is only potential", async () => {
    const { body } = await createScan(app, alice.token, MIXED);
    const byRule = Object.fromEntries(body.findings.map((item) => [item.ruleId, item]));

    expect(byRule["no-eval"]).toMatchObject({ severity: "critical", kind: "confirmed" });
    expect(byRule["cs/hardcoded-secret"]).toMatchObject({ kind: "potential" });
    expect(body.scan.summary.confirmed).toBeGreaterThanOrEqual(1);
    expect(body.scan.summary.potential).toBeGreaterThanOrEqual(1);
  });

  test("GET /api/scans/:id returns the saved code", async () => {
    const created = await createScan(app, alice.token, MIXED);
    const response = await request(app)
      .get(`/api/scans/${created.body.scan._id}`)
      .set(auth(alice.token));

    expect(response.status).toBe(200);
    expect(response.body.scan.code).toBe(MIXED);
    expect(response.body.scan.score.total).toBe(created.body.scan.score.total);
  });

  test("the findings endpoint can filter by severity, kind and category", async () => {
    const created = await createScan(app, alice.token, MIXED);
    const base = `/api/scans/${created.body.scan._id}/findings`;

    const critical = await request(app).get(`${base}?severity=critical`).set(auth(alice.token));
    const potential = await request(app).get(`${base}?kind=potential`).set(auth(alice.token));
    const security = await request(app).get(`${base}?category=security`).set(auth(alice.token));
    const invalid = await request(app).get(`${base}?severity=fatal`).set(auth(alice.token));

    expect(critical.status).toBe(200);
    expect(critical.body.findings.every((item) => item.severity === "critical")).toBe(true);
    expect(potential.body.findings.every((item) => item.kind === "potential")).toBe(true);
    expect(security.body.findings.every((item) => item.category === "security")).toBe(true);
    expect(invalid.status).toBe(400);
  });

  test("a syntax error is reported and the score is at most 20", async () => {
    const response = await createScan(app, alice.token, "function (\n", "broken.js");

    expect(response.status).toBe(201);
    expect(response.body.findings.map((item) => item.ruleId)).toContain("syntax-error");
    expect(response.body.scan.score.total).toBeLessThanOrEqual(20);
  });

  test("clean code gets no findings and the best score", async () => {
    const response = await createScan(
      app,
      alice.token,
      code("export function add(a, b) {", "  return a + b;", "}")
    );

    expect(response.body.findings).toEqual([]);
    expect(response.body.scan.score.total).toBe(100);
  });

  test("the file name is cleaned and has a default", async () => {
    const cleaned = await createScan(app, alice.token, "export const a = 1;\n", "../../secret/evil name?.js");
    const missing = await request(app)
      .post("/api/scans")
      .set(auth(alice.token))
      .send({ code: "export const a = 1;\n" });

    expect(cleaned.body.scan.fileName).toBe("evil name_.js");
    expect(missing.body.scan.fileName).toBe("untitled.js");
  });

  describe("validation (400)", () => {
    const post = (body) => request(app).post("/api/scans").set(auth(alice.token)).send(body);

    test("empty or blank code", async () => {
      expect((await post({ code: "" })).status).toBe(400);
      expect((await post({ code: "   \n  " })).status).toBe(400);
    });

    test("code that is not text", async () => {
      expect((await post({ code: 123 })).status).toBe(400);
      expect((await post({ code: { $gt: "" } })).status).toBe(400);
    });

    test("code that is too long", async () => {
      const response = await post({ code: "a".repeat(200001) });

      expect(response.status).toBe(400);
      expect(response.body.errors[0].message).toMatch(/at most/i);
    });

    test("an unsupported language", async () => {
      const response = await post({ code: "print(1)", language: "python" });

      expect(response.status).toBe(400);
      expect(response.body.errors[0].message).toMatch(/not supported/i);
    });

    test("a file name that is too long", async () => {
      expect((await post({ code: "const a = 1;", fileName: "a".repeat(101) })).status).toBe(400);
    });

    test("an invalid scan id", async () => {
      const response = await request(app).get("/api/scans/not-an-id").set(auth(alice.token));

      expect(response.status).toBe(400);
    });
  });
});

describe("authorization: users only see their own data", () => {
  let aliceScan;
  let aliceScanTwo;

  beforeAll(async () => {
    aliceScan = (await createScan(app, alice.token, MIXED, "private.js")).body;
    aliceScanTwo = (await createScan(app, alice.token, "export const a = 1;\n")).body;
  });

  test("another user cannot read the scan, its findings or its history (404)", async () => {
    const id = aliceScan.scan._id;

    for (const url of [
      `/api/scans/${id}`,
      `/api/scans/${id}/findings`,
      `/api/scans/${id}/history`,
    ]) {
      const response = await request(app).get(url).set(auth(bob.token));
      expect([url, response.status]).toEqual([url, 404]);
    }
  });

  test("another user cannot re-scan, explain or compare it (404)", async () => {
    const id = aliceScan.scan._id;
    const findingId = aliceScan.findings[0]._id;

    const rescan = await request(app)
      .post(`/api/scans/${id}/rescan`)
      .set(auth(bob.token))
      .send({ code: "export const a = 1;\n" });
    const explain = await request(app)
      .post(`/api/scans/${id}/explain`)
      .set(auth(bob.token))
      .send({ findingIds: [findingId] });
    const compare = await request(app)
      .get(`/api/scans/compare?from=${id}&to=${aliceScanTwo.scan._id}`)
      .set(auth(bob.token));

    expect(rescan.status).toBe(404);
    expect(explain.status).toBe(404);
    expect(compare.status).toBe(404);
  });

  test("the list of another user does not contain the scan", async () => {
    const response = await request(app).get("/api/scans").set(auth(bob.token));

    expect(response.status).toBe(200);
    expect(response.body.scans).toEqual([]);
    expect(response.body.pagination.total).toBe(0);
  });

  test("the owner still sees the scan", async () => {
    const response = await request(app).get("/api/scans").set(auth(alice.token));
    const ids = response.body.scans.map((item) => item._id);

    expect(ids).toContain(aliceScan.scan._id);
  });
});