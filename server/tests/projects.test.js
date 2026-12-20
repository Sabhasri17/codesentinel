const request = require("supertest");
const mongoose = require("mongoose");
const app = require("../src/app");
const Finding = require("../src/models/Finding");
const Project = require("../src/models/Project");
const Scan = require("../src/models/Scan");
const { connectTestDatabase, clearDatabase, closeDatabase } = require("./helpers/database");
const { registerUser, auth, rescan, code } = require("./helpers/testUtils");

const BAD = code("export function run(input) {", "  return eval(input);", "}");
const CLEAN = code("export function add(a, b) {", "  return a + b;", "}");

const api = {
  create: (token, body) => request(app).post("/api/projects").set(auth(token)).send(body),
  list: (token, query = "") => request(app).get(`/api/projects${query}`).set(auth(token)),
  get: (token, id) => request(app).get(`/api/projects/${id}`).set(auth(token)),
  update: (token, id, body) =>
    request(app).put(`/api/projects/${id}`).set(auth(token)).send(body),
  remove: (token, id, query = "") =>
    request(app).delete(`/api/projects/${id}${query}`).set(auth(token)),
  scan: (token, project, codeText = BAD, fileName = "p.js") =>
    request(app)
      .post("/api/scans")
      .set(auth(token))
      .send({ code: codeText, fileName, project }),
  assign: (token, scanId, body) =>
    request(app).put(`/api/scans/${scanId}/project`).set(auth(token)).send(body),
  scans: (token, query = "") => request(app).get(`/api/scans${query}`).set(auth(token)),
};

const newId = () => new mongoose.Types.ObjectId().toString();

beforeAll(async () => {
  await connectTestDatabase();
  await clearDatabase();
});

afterAll(async () => {
  await clearDatabase();
  await closeDatabase();
});

describe("access", () => {
  test("every project route needs a token (401)", async () => {
    const id = newId();

    for (const [method, url] of [
      ["post", "/api/projects"],
      ["get", "/api/projects"],
      ["get", `/api/projects/${id}`],
      ["put", `/api/projects/${id}`],
      ["delete", `/api/projects/${id}`],
      ["put", `/api/scans/${id}/project`],
    ]) {
      const response = await request(app)[method](url).send({});
      expect([method, url, response.status]).toEqual([method, url, 401]);
    }
  });
});

describe("creating a project", () => {
  let owner;
  let stranger;

  beforeAll(async () => {
    owner = await registerUser(app);
    stranger = await registerUser(app);
  });

  test("creates a project with empty statistics (201)", async () => {
    const response = await api.create(owner.token, {
      name: "  My App  ",
      description: "  First project  ",
    });

    expect(response.status).toBe(201);
    expect(response.body.project).toMatchObject({
      name: "My App",
      description: "First project",
      user: owner.user._id,
      stats: { scanCount: 0, lastScanAt: null, latestScore: null, averageScore: null },
    });
    expect(response.body.project.nameKey).toBeUndefined();
    expect(response.body.project.__v).toBeUndefined();
  });

  test("the description is optional", async () => {
    const response = await api.create(owner.token, { name: "No description" });

    expect(response.status).toBe(201);
    expect(response.body.project.description).toBe("");
  });

  test("the owner, the id and the dates cannot be set from the request", async () => {
    const forgedId = newId();
    const response = await api.create(owner.token, {
      name: "Mass assignment",
      user: stranger.user._id,
      _id: forgedId,
      nameKey: "hacked",
      createdAt: "2000-01-01T00:00:00.000Z",
    });

    expect(response.status).toBe(201);
    expect(response.body.project.user).toBe(owner.user._id);
    expect(response.body.project._id).not.toBe(forgedId);
    expect(new Date(response.body.project.createdAt).getFullYear()).toBeGreaterThan(2020);

    const saved = await Project.findById(response.body.project._id).select("+nameKey");
    expect(saved.nameKey).toBe("mass assignment");
  });

  test.each([
    ["no name", {}],
    ["a name that is too short", { name: "A" }],
    ["a name that is too long", { name: "x".repeat(61) }],
    ["a name that is a number", { name: 5 }],
    ["a name that is an operator object", { name: { $ne: null } }],
    ["a description that is too long", { name: "Valid name", description: "x".repeat(301) }],
    ["a description that is a number", { name: "Valid name", description: 5 }],
  ])("rejects %s (400)", async (label, body) => {
    const response = await api.create(owner.token, body);

    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Validation failed");
  });

  test("the same name twice is refused, and Shop and shop are the same (409)", async () => {
    expect((await api.create(owner.token, { name: "Shop" })).status).toBe(201);

    const second = await api.create(owner.token, { name: "shop" });

    expect(second.status).toBe(409);
    expect(second.body.message).toMatch(/already have a project/i);
  });

  test("another user can use the same name", async () => {
    const response = await api.create(stranger.token, { name: "Shop" });

    expect(response.status).toBe(201);
  });

  test("a user can have at most 50 projects", async () => {
    const limited = await registerUser(app);

    await Project.insertMany(
      Array.from({ length: 50 }, (_, index) => ({
        user: limited.user._id,
        name: `Project ${index}`,
        nameKey: `project ${index}`,
      }))
    );

    const response = await api.create(limited.token, { name: "One too many" });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/at most 50/);
  });
});

describe("listing and reading projects", () => {
  let a;
  let b;
  let alpha;

  beforeAll(async () => {
    a = await registerUser(app);
    b = await registerUser(app);

    alpha = (await api.create(a.token, { name: "Alpha" })).body.project;
    await api.create(a.token, { name: "Beta" });
    await api.create(b.token, { name: "Gamma" });
  });

  test("a user sees only their own projects", async () => {
    const response = await api.list(a.token);

    expect(response.status).toBe(200);
    expect(response.body.projects.map((item) => item.name).sort()).toEqual(["Alpha", "Beta"]);
    expect(response.body.count).toBe(2);
  });

  test("searches by name, and special characters do nothing special", async () => {
    const found = await api.list(a.token, "?search=ALP");
    const dots = await api.list(a.token, "?search=.*");

    expect(found.body.projects.map((item) => item.name)).toEqual(["Alpha"]);
    expect(dots.status).toBe(200);
    expect(dots.body.projects).toEqual([]);
  });

  test("an operator in the search cannot reveal projects of other users", async () => {
    const response = await api.list(a.token, "?search[$ne]=x");

    expect(response.status).toBe(200);
    expect(response.body.projects.every((item) => item.user === a.user._id)).toBe(true);
    expect(response.body.projects.map((item) => item.name)).not.toContain("Gamma");
  });

  test("the statistics come from the real scans of the project", async () => {
    const first = (await api.scan(a.token, alpha._id, BAD, "bad.js")).body.scan;
    const second = (await api.scan(a.token, alpha._id, CLEAN, "clean.js")).body.scan;

    const response = await api.get(a.token, alpha._id);
    const mean = Math.round(((first.score.total + second.score.total) / 2) * 10) / 10;

    expect(response.status).toBe(200);
    expect(response.body.project.stats).toMatchObject({
      scanCount: 2,
      latestScore: second.score.total,
      averageScore: mean,
    });
    expect(new Date(response.body.project.stats.lastScanAt).getTime()).toBe(
      new Date(second.createdAt).getTime()
    );

    const list = await api.list(a.token);
    const listed = list.body.projects.find((item) => item._id === alpha._id);
    expect(listed.stats.scanCount).toBe(2);
  });

  test("another user cannot read the project (404)", async () => {
    expect((await api.get(b.token, alpha._id)).status).toBe(404);
  });

  test("an invalid or unknown id is handled (400 or 404)", async () => {
    expect((await api.get(a.token, "not-an-id")).status).toBe(400);
    expect((await api.get(a.token, newId())).status).toBe(404);
  });
});

describe("updating a project", () => {
  let owner;
  let stranger;
  let project;

  beforeAll(async () => {
    owner = await registerUser(app);
    stranger = await registerUser(app);

    project = (await api.create(owner.token, { name: "Original", description: "Old text" }))
      .body.project;
    await api.create(owner.token, { name: "Taken" });
  });

  test("changes the name and keeps the description", async () => {
    const response = await api.update(owner.token, project._id, { name: "Renamed" });

    expect(response.status).toBe(200);
    expect(response.body.project).toMatchObject({
      name: "Renamed",
      description: "Old text",
      stats: { scanCount: 0 },
    });
  });

  test("changes only the description", async () => {
    const response = await api.update(owner.token, project._id, { description: "New text" });

    expect(response.status).toBe(200);
    expect(response.body.project).toMatchObject({ name: "Renamed", description: "New text" });
  });

  test("only the case of the name can change", async () => {
    const response = await api.update(owner.token, project._id, { name: "RENAMED" });

    expect(response.status).toBe(200);
    expect(response.body.project.name).toBe("RENAMED");
  });

  test("a name that another project has is refused (409)", async () => {
    const response = await api.update(owner.token, project._id, { name: "taken" });

    expect(response.status).toBe(409);
  });

  test("an empty request and bad values are refused (400)", async () => {
    expect((await api.update(owner.token, project._id, {})).status).toBe(400);
    expect((await api.update(owner.token, project._id, { name: "A" })).status).toBe(400);
    expect((await api.update(owner.token, project._id, { name: { $ne: 1 } })).status).toBe(400);
  });

  test("the owner cannot be changed through the request", async () => {
    await api.update(owner.token, project._id, {
      description: "Still mine",
      user: stranger.user._id,
    });

    const saved = await Project.findById(project._id);
    expect(String(saved.user)).toBe(owner.user._id);
  });

  test("another user cannot change the project (404), and nothing changes", async () => {
    const response = await api.update(stranger.token, project._id, { name: "Stolen" });

    expect(response.status).toBe(404);
    expect((await Project.findById(project._id)).name).not.toBe("Stolen");
  });

  test("an invalid id is refused (400)", async () => {
    expect((await api.update(owner.token, "bad", { name: "Valid name" })).status).toBe(400);
  });
});

describe("deleting a project", () => {
  let owner;
  let stranger;

  beforeAll(async () => {
    owner = await registerUser(app);
    stranger = await registerUser(app);
  });

  test("by default the scans are kept and become unassigned", async () => {
    const project = (await api.create(owner.token, { name: "Keep scans" })).body.project;
    await api.scan(owner.token, project._id, BAD, "one.js");
    await api.scan(owner.token, project._id, CLEAN, "two.js");
    const outside = (await api.scan(owner.token, undefined, CLEAN, "outside.js")).body.scan;

    const response = await api.remove(owner.token, project._id);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ scansDetached: 2, scansRemoved: 0 });
    expect((await api.get(owner.token, project._id)).status).toBe(404);

    const unassigned = await api.scans(owner.token, "?project=none");
    const names = unassigned.body.scans.map((item) => item.fileName);
    expect(names).toEqual(expect.arrayContaining(["one.js", "two.js", "outside.js"]));
    expect(await Scan.exists({ _id: outside._id })).toBeTruthy();
  });

  test("with deleteScans=true the scans and their findings are deleted too", async () => {
    const project = (await api.create(owner.token, { name: "Remove scans" })).body.project;
    const first = (await api.scan(owner.token, project._id, BAD, "gone1.js")).body.scan;
    const second = (await api.scan(owner.token, project._id, BAD, "gone2.js")).body.scan;
    const outside = (await api.scan(owner.token, undefined, BAD, "stays.js")).body.scan;

    const ids = [first._id, second._id];
    expect(await Finding.countDocuments({ scan: { $in: ids } })).toBeGreaterThan(0);

    const response = await api.remove(owner.token, project._id, "?deleteScans=true");

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ scansRemoved: 2, scansDetached: 0 });
    expect(await Scan.countDocuments({ _id: { $in: ids } })).toBe(0);
    expect(await Finding.countDocuments({ scan: { $in: ids } })).toBe(0);
    expect(await Scan.exists({ _id: outside._id })).toBeTruthy();
    expect(await Finding.countDocuments({ scan: outside._id })).toBeGreaterThan(0);
  });

  test("another user cannot delete the project (404), and nothing is lost", async () => {
    const project = (await api.create(owner.token, { name: "Protected" })).body.project;
    const scan = (await api.scan(owner.token, project._id, BAD, "safe.js")).body.scan;

    const response = await api.remove(stranger.token, project._id, "?deleteScans=true");

    expect(response.status).toBe(404);
    expect(await Project.exists({ _id: project._id })).toBeTruthy();
    expect(await Scan.exists({ _id: scan._id })).toBeTruthy();
  });

  test("a bad deleteScans value or id is refused (400)", async () => {
    const project = (await api.create(owner.token, { name: "Bad query" })).body.project;

    expect((await api.remove(owner.token, project._id, "?deleteScans=maybe")).status).toBe(400);
    expect((await api.remove(owner.token, "bad")).status).toBe(400);
  });

  test("deleting does not touch a project of another user with the same name", async () => {
    const mine = (await api.create(owner.token, { name: "Same name" })).body.project;
    const theirs = (await api.create(stranger.token, { name: "Same name" })).body.project;

    await api.remove(owner.token, mine._id);

    expect(await Project.exists({ _id: theirs._id })).toBeTruthy();
  });
});

describe("scans and projects", () => {
  let owner;
  let stranger;
  let shop;
  let blog;

  beforeAll(async () => {
    owner = await registerUser(app);
    stranger = await registerUser(app);

    shop = (await api.create(owner.token, { name: "Shop" })).body.project;
    blog = (await api.create(owner.token, { name: "Blog" })).body.project;

    await api.scan(owner.token, shop._id, BAD, "shop.js");
    await api.scan(owner.token, blog._id, BAD, "blog.js");
    await api.scan(owner.token, undefined, BAD, "loose.js");
  });

  test("a scan can be created in a project, and without one", async () => {
    const inProject = await api.scan(owner.token, shop._id, CLEAN, "created.js");
    const without = await api.scan(owner.token, undefined, CLEAN, "created2.js");

    expect(inProject.status).toBe(201);
    expect(inProject.body.scan.project).toBe(shop._id);
    expect(without.body.scan.project).toBeNull();
  });

  test("a project of another user is refused (404) and no scan is saved", async () => {
    const before = await Scan.countDocuments({ user: stranger.user._id });
    const response = await api.scan(stranger.token, shop._id);

    expect(response.status).toBe(404);
    expect(response.body.message).toMatch(/project not found/i);
    expect(await Scan.countDocuments({ user: stranger.user._id })).toBe(before);
  });

  test("an invalid project id is refused (400)", async () => {
    expect((await api.scan(owner.token, "abc")).status).toBe(400);
    expect((await api.scan(owner.token, { $ne: null })).status).toBe(400);
  });

  test("the list can be filtered by project, and by no project", async () => {
    const inShop = await api.scans(owner.token, `?project=${shop._id}`);
    const inBlog = await api.scans(owner.token, `?project=${blog._id}`);
    const none = await api.scans(owner.token, "?project=none");

    expect(inShop.body.scans.every((item) => item.project._id === shop._id)).toBe(true);
    expect(inShop.body.scans.map((item) => item.fileName)).toEqual(
      expect.arrayContaining(["shop.js", "created.js"])
    );
    expect(inBlog.body.scans.map((item) => item.fileName)).toEqual(["blog.js"]);
    expect(none.body.scans.every((item) => item.project === null)).toBe(true);
    expect(none.body.scans.map((item) => item.fileName)).toEqual(
      expect.arrayContaining(["loose.js", "created2.js"])
    );
  });

  test("the list shows the name of the project", async () => {
    const response = await api.scans(owner.token, `?project=${blog._id}`);

    expect(response.body.scans[0].project).toMatchObject({ _id: blog._id, name: "Blog" });
  });

  test("a scan shows the name of its project, or null", async () => {
    const list = await api.scans(owner.token, "?search=blog.js");
    const single = await request(app)
      .get(`/api/scans/${list.body.scans[0]._id}`)
      .set(auth(owner.token));

    expect(single.body.scan.project).toMatchObject({ _id: blog._id, name: "Blog" });

    const loose = await api.scans(owner.token, "?search=loose.js");
    const looseScan = await request(app)
      .get(`/api/scans/${loose.body.scans[0]._id}`)
      .set(auth(owner.token));

    expect(looseScan.body.scan.project).toBeNull();
  });

  test("bad project filters are refused (400), another user's project gives nothing", async () => {
    expect((await api.scans(owner.token, "?project=abc")).status).toBe(400);

    const theirs = await api.scans(stranger.token, `?project=${shop._id}`);
    expect(theirs.status).toBe(200);
    expect(theirs.body.scans).toEqual([]);
  });

  test("a re-scan stays in the project of the scan it came from", async () => {
    const first = (await api.scan(owner.token, blog._id, BAD, "chain.js")).body.scan;
    const second = (await rescan(app, owner.token, first._id, CLEAN)).body;

    expect(second.scan.version).toBe(2);
    expect(second.scan.project).toBe(blog._id);
  });

  describe("moving a scan to another project", () => {
    let v1;
    let v2;

    beforeAll(async () => {
      v1 = (await api.scan(owner.token, shop._id, BAD, "moving.js")).body.scan;
      v2 = (await rescan(app, owner.token, v1._id, CLEAN)).body.scan;
    });

    test("the whole chain of re-scans moves together", async () => {
      const response = await api.assign(owner.token, v2._id, { project: blog._id });

      expect(response.status).toBe(200);
      expect(response.body.project).toMatchObject({ _id: blog._id, name: "Blog" });
      expect(response.body.updated).toBe(2);

      const inBlog = await api.scans(owner.token, `?project=${blog._id}&search=moving.js`);
      expect(inBlog.body.scans).toHaveLength(2);

      const inShop = await api.scans(owner.token, `?project=${shop._id}&search=moving.js`);
      expect(inShop.body.scans).toHaveLength(0);
    });

    test("null removes the project from the whole chain", async () => {
      const response = await api.assign(owner.token, v1._id, { project: null });

      expect(response.status).toBe(200);
      expect(response.body.project).toBeNull();

      const none = await api.scans(owner.token, "?project=none&search=moving.js");
      expect(none.body.scans).toHaveLength(2);
    });

    test("a project of another user is refused (404) and nothing moves", async () => {
      const theirs = (await api.create(stranger.token, { name: "Theirs" })).body.project;
      const response = await api.assign(owner.token, v1._id, { project: theirs._id });

      expect(response.status).toBe(404);

      const none = await api.scans(owner.token, "?project=none&search=moving.js");
      expect(none.body.scans).toHaveLength(2);
    });

    test("a scan of another user cannot be moved (404)", async () => {
      const response = await api.assign(stranger.token, v1._id, { project: null });

      expect(response.status).toBe(404);
    });

    test.each([
      ["no project field", {}],
      ["a text that is not an id", { project: "abc" }],
      ["a number", { project: 123 }],
      ["an operator object", { project: { $ne: null } }],
    ])("rejects %s (400)", async (label, body) => {
      const response = await api.assign(owner.token, v1._id, body);

      expect(response.status).toBe(400);
    });

    test("an invalid scan id is refused (400)", async () => {
      expect((await api.assign(owner.token, "bad", { project: null })).status).toBe(400);
    });
  });
});