const request = require("supertest");
const app = require("../src/app");
const { connectTestDatabase, clearDatabase, closeDatabase } = require("./helpers/database");
const { registerUser, auth, createScan, rescan, code } = require("./helpers/testUtils");

const BAD = code(
  "const unused = 1;",
  "export function run(input) {",
  "  return eval(input);",
  "}"
);

const FIXED = code("export function run(input) {", "  return JSON.parse(input);", "}");

const WORSE = code(
  "export function run(input) {",
  "  return JSON.parse(input);",
  "}",
  "export function bad(x) {",
  "  return eval(x);",
  "}"
);

let user;
let other;

beforeAll(async () => {
  await connectTestDatabase();
  await clearDatabase();
  user = await registerUser(app);
  other = await registerUser(app);
});

afterAll(async () => {
  await clearDatabase();
  await closeDatabase();
});

describe("fix verification", () => {
  let v1;
  let v2;
  let v3;

  beforeAll(async () => {
    v1 = (await createScan(app, user.token, BAD, "fix.js")).body;
    v2 = (await rescan(app, user.token, v1.scan._id, FIXED)).body;
    v3 = (await rescan(app, user.token, v2.scan._id, WORSE)).body;
  });

  test("a good fix: resolved issues, nothing new, a higher score", () => {
    const { comparison, scan } = v2;

    expect(scan.version).toBe(2);
    expect(scan.parentScan).toBe(v1.scan._id);
    expect(scan.rootScan).toBe(v1.scan._id);
    expect(scan.fileName).toBe("fix.js");

    expect(comparison.verdict).toBe("improved");
    expect(comparison.resolved.map((item) => item.ruleId)).toEqual(
      expect.arrayContaining(["no-eval", "no-unused-vars"])
    );
    expect(comparison.introduced).toEqual([]);
    expect(comparison.scoreChange).toBeGreaterThan(0);
    expect(comparison.to.score).toBeGreaterThan(comparison.from.score);
  });

  test("a bad change: a new issue and a verdict of worse", () => {
    const { comparison, scan } = v3;

    expect(scan.version).toBe(3);
    expect(scan.rootScan).toBe(v1.scan._id); // the chain keeps the first scan as its root
    expect(comparison.verdict).toBe("worse");
    expect(comparison.introduced.map((item) => item.ruleId)).toContain("no-eval");
    expect(comparison.scoreChange).toBeLessThan(0);
  });

  test("the comparison counts add up", () => {
    const { counts } = v3.comparison;

    expect(counts.resolved + counts.remaining).toBe(counts.previousTotal);
    expect(counts.remaining + counts.introduced).toBe(counts.currentTotal);
  });

  test("a re-scan does not change the earlier scan", async () => {
    const parent = await request(app)
      .get(`/api/scans/${v1.scan._id}`)
      .set(auth(user.token));
    const findings = await request(app)
      .get(`/api/scans/${v1.scan._id}/findings`)
      .set(auth(user.token));

    expect(parent.body.scan.version).toBe(1);
    expect(parent.body.scan.code).toBe(BAD);
    expect(findings.body.count).toBe(v1.findings.length);
  });

  test("the history lists every version, oldest first, from any version", async () => {
    for (const scan of [v1, v2, v3]) {
      const response = await request(app)
        .get(`/api/scans/${scan.scan._id}/history`)
        .set(auth(user.token));

      expect(response.status).toBe(200);
      expect(response.body.scans.map((item) => item.version)).toEqual([1, 2, 3]);
      expect(response.body.scans.map((item) => item._id)).toEqual([
        v1.scan._id,
        v2.scan._id,
        v3.scan._id,
      ]);
    }
  });

  test("compare any two scans of the chain (first to last is mixed)", async () => {
    const response = await request(app)
      .get(`/api/scans/compare?from=${v1.scan._id}&to=${v3.scan._id}`)
      .set(auth(user.token));

    expect(response.status).toBe(200);
    expect(response.body.comparison.verdict).toBe("mixed");
    expect(response.body.comparison.from.version).toBe(1);
    expect(response.body.comparison.to.version).toBe(3);
  });

  test("compare needs two different valid scans (400)", async () => {
    const id = v1.scan._id;

    const same = await request(app)
      .get(`/api/scans/compare?from=${id}&to=${id}`)
      .set(auth(user.token));
    const missing = await request(app).get("/api/scans/compare").set(auth(user.token));
    const invalid = await request(app)
      .get("/api/scans/compare?from=abc&to=def")
      .set(auth(user.token));

    expect(same.status).toBe(400);
    expect(missing.status).toBe(400);
    expect(invalid.status).toBe(400);
  });

  test("a re-scan needs real code (400)", async () => {
    const empty = await rescan(app, user.token, v1.scan._id, "   ");
    const missing = await request(app)
      .post(`/api/scans/${v1.scan._id}/rescan`)
      .set(auth(user.token))
      .send({});

    expect(empty.status).toBe(400);
    expect(missing.status).toBe(400);
  });

  test("moving code down gives 'unchanged': nothing resolved, nothing new", async () => {
    const first = (await createScan(app, user.token, BAD, "shift.js")).body;
    const shifted = (await rescan(app, user.token, first.scan._id, `\n\n\n${BAD}`)).body;

    expect(shifted.comparison.verdict).toBe("unchanged");
    expect(shifted.comparison.resolved).toEqual([]);
    expect(shifted.comparison.introduced).toEqual([]);
    expect(shifted.comparison.remaining).toHaveLength(first.findings.length);
  });

  test("another user cannot compare or re-scan the chain (404)", async () => {
    const compare = await request(app)
      .get(`/api/scans/compare?from=${v1.scan._id}&to=${v3.scan._id}`)
      .set(auth(other.token));
    const attempt = await rescan(app, other.token, v1.scan._id, FIXED);

    expect(compare.status).toBe(404);
    expect(attempt.status).toBe(404);
  });
});

describe("scan history list (search, sort, filter, pages)", () => {
  let person;
  let scans;

  beforeAll(async () => {
    person = await registerUser(app);

    scans = [];
    scans.push((await createScan(app, person.token, "export const a = 1;\n", "alpha.js")).body);
    scans.push((await createScan(app, person.token, BAD, "beta.js")).body);
    scans.push(
      (
        await createScan(
          app,
          person.token,
          code('const password = "SuperSecret123";', "export { password };"),
          "gamma.js"
        )
      ).body
    );
    scans.push((await createScan(app, person.token, "function (\n", "delta.js")).body);
  });

  const list = (query = "") =>
    request(app).get(`/api/scans${query}`).set(auth(person.token));

  test("lists only this user's scans, newest first by default", async () => {
    const response = await list();
    const dates = response.body.scans.map((item) => new Date(item.createdAt).getTime());

    expect(response.status).toBe(200);
    expect(response.body.pagination.total).toBe(4);
    expect(dates).toEqual([...dates].sort((a, b) => b - a));
  });

  test("sorts oldest first", async () => {
    const response = await list("?sort=oldest");
    const dates = response.body.scans.map((item) => new Date(item.createdAt).getTime());

    expect(dates).toEqual([...dates].sort((a, b) => a - b));
  });

  test("sorts by the highest and the lowest score", async () => {
    const high = (await list("?sort=score-high")).body.scans.map((item) => item.score.total);
    const low = (await list("?sort=score-low")).body.scans.map((item) => item.score.total);

    expect(high).toEqual([...high].sort((a, b) => b - a));
    expect(low).toEqual([...low].sort((a, b) => a - b));
    expect(high[0]).toBe(100);
  });

  test("searches by file name (not case sensitive)", async () => {
    const response = await list("?search=BETA");

    expect(response.body.scans.map((item) => item.fileName)).toEqual(["beta.js"]);
  });

  test("special characters in the search cannot break the query or match everything", async () => {
    const dot = await list("?search=.*");
    const bracket = await list("?search=(");

    expect(dot.status).toBe(200);
    expect(dot.body.scans).toEqual([]);
    expect(bracket.status).toBe(200);
    expect(bracket.body.scans).toEqual([]);
  });

  test("the critical filter returns exactly the scans that have critical issues", async () => {
    const everything = (await list()).body.scans;
    const expected = everything.filter((item) => item.summary.critical > 0).length;
    const filtered = (await list("?critical=true")).body.scans;

    expect(expected).toBeGreaterThan(0);
    expect(expected).toBeLessThan(everything.length);
    expect(filtered).toHaveLength(expected);
    expect(filtered.every((item) => item.summary.critical > 0)).toBe(true);
  });

  test("paging splits the list", async () => {
    const first = await list("?limit=3&page=1");
    const second = await list("?limit=3&page=2");

    expect(first.body.scans).toHaveLength(3);
    expect(second.body.scans).toHaveLength(1);
    expect(first.body.pagination).toMatchObject({ total: 4, pages: 2, limit: 3 });
    expect(first.body.scans[0]._id).not.toBe(second.body.scans[0]._id);
  });

  test("the list never contains the code", async () => {
    const response = await list();

    expect(response.body.scans.every((item) => item.code === undefined)).toBe(true);
  });

  test("bad query values are rejected (400)", async () => {
    for (const query of [
      "?sort=random",
      "?limit=100",
      "?limit=0",
      "?page=0",
      "?critical=maybe",
    ]) {
      const response = await list(query);
      expect([query, response.status]).toEqual([query, 400]);
    }
  });

  describe("dashboard numbers come from the real records", () => {
    test("a new user has zeros and no average score", async () => {
      const fresh = await registerUser(app);
      const response = await request(app).get("/api/dashboard/summary").set(auth(fresh.token));

      expect(response.status).toBe(200);
      expect(response.body.totals).toMatchObject({
        totalScans: 0,
        totalIssues: 0,
        critical: 0,
        warning: 0,
        suggestion: 0,
      });
      expect(response.body.averageScore).toBeNull();
      expect(response.body.recentScans).toEqual([]);
    });

    test("the totals and the average match the saved scans", async () => {
      const everything = (await list()).body.scans;
      const response = await request(app)
        .get("/api/dashboard/summary")
        .set(auth(person.token));

      const sum = (field) =>
        everything.reduce((total, item) => total + item.summary[field], 0);
      const mean =
        everything.reduce((total, item) => total + item.score.total, 0) / everything.length;

      expect(response.status).toBe(200);
      expect(response.body.totals.totalScans).toBe(everything.length);
      expect(response.body.totals.totalIssues).toBe(sum("total"));
      expect(response.body.totals.critical).toBe(sum("critical"));
      expect(response.body.totals.warning).toBe(sum("warning"));
      expect(response.body.totals.suggestion).toBe(sum("suggestion"));
      expect(response.body.averageScore).toBe(Math.round(mean * 10) / 10);
    });

    test("the chart is ordered oldest to newest and has the scores", async () => {
      const response = await request(app)
        .get("/api/dashboard/summary")
        .set(auth(person.token));
      const dates = response.body.chart.map((item) => new Date(item.createdAt).getTime());

      expect(response.body.chart).toHaveLength(4);
      expect(dates).toEqual([...dates].sort((a, b) => a - b));
      expect(response.body.chart.every((item) => typeof item.score === "number")).toBe(true);
    });
  });
});