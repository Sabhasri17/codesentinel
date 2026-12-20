const Project = require("../models/Project");
const Scan = require("../models/Scan");
const Finding = require("../models/Finding");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");
const escapeRegex = require("../utils/escapeRegex");

const MAX_PROJECTS = 50;

const round1 = (number) => Math.round(number * 10) / 10;

// The numbers of every project, calculated from the real scans (not stored)
async function loadStats(userId, projectIds) {
  if (projectIds.length === 0) return new Map();

  const rows = await Scan.aggregate([
    { $match: { user: userId, project: { $in: projectIds } } },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: "$project",
        scanCount: { $sum: 1 },
        lastScanAt: { $first: "$createdAt" },
        latestScore: { $first: "$score.total" },
        averageScore: { $avg: "$score.total" },
      },
    },
  ]);

  return new Map(rows.map((row) => [String(row._id), row]));
}

function present(project, row) {
  return {
    ...project.toJSON(),
    stats: {
      scanCount: row ? row.scanCount : 0,
      lastScanAt: row ? row.lastScanAt : null,
      latestScore: row && row.latestScore !== undefined ? row.latestScore : null,
      averageScore:
        row && row.averageScore !== null && row.averageScore !== undefined
          ? round1(row.averageScore)
          : null,
    },
  };
}

async function findOwnProject(req) {
  const project = await Project.findOne({ _id: req.params.id, user: req.user._id });

  if (!project) {
    throw new AppError("Project not found.", 404);
  }

  return project;
}

// POST /api/projects
const createProject = asyncHandler(async (req, res) => {
  // Only these two fields are read from the body, so nobody can set the owner or the id
  const name = req.body.name;
  const description = req.body.description || "";

  const count = await Project.countDocuments({ user: req.user._id });
  if (count >= MAX_PROJECTS) {
    throw new AppError(`You can have at most ${MAX_PROJECTS} projects.`, 400);
  }

  const duplicate = await Project.exists({
    user: req.user._id,
    nameKey: name.toLowerCase(),
  });
  if (duplicate) {
    throw new AppError("You already have a project with this name.", 409);
  }

  const project = await Project.create({ user: req.user._id, name, description });

  res.status(201).json({
    success: true,
    message: "Project created",
    project: present(project),
  });
});

// GET /api/projects
const listProjects = asyncHandler(async (req, res) => {
  const filter = { user: req.user._id };

  if (req.query.search) {
    filter.name = { $regex: escapeRegex(req.query.search), $options: "i" };
  }

  const projects = await Project.find(filter).sort({ updatedAt: -1 }).limit(100);
  const stats = await loadStats(
    req.user._id,
    projects.map((project) => project._id)
  );

  res.json({
    success: true,
    count: projects.length,
    projects: projects.map((project) => present(project, stats.get(String(project._id)))),
  });
});

// GET /api/projects/:id
const getProject = asyncHandler(async (req, res) => {
  const project = await findOwnProject(req);
  const stats = await loadStats(req.user._id, [project._id]);

  res.json({ success: true, project: present(project, stats.get(String(project._id))) });
});

// PUT /api/projects/:id
const updateProject = asyncHandler(async (req, res) => {
  const { name, description } = req.body || {};

  if (name === undefined && description === undefined) {
    throw new AppError("Send a name or a description to change.", 400);
  }

  const project = await findOwnProject(req);

  if (name !== undefined) {
    const duplicate = await Project.exists({
      user: req.user._id,
      nameKey: name.toLowerCase(),
      _id: { $ne: project._id },
    });

    if (duplicate) {
      throw new AppError("You already have a project with this name.", 409);
    }

    project.name = name;
  }

  if (description !== undefined) {
    project.description = description;
  }

  await project.save();

  const stats = await loadStats(req.user._id, [project._id]);

  res.json({
    success: true,
    message: "Project updated",
    project: present(project, stats.get(String(project._id))),
  });
});

// DELETE /api/projects/:id   (?deleteScans=true also deletes the scans of the project)
const deleteProject = asyncHandler(async (req, res) => {
  const alsoDeleteScans = String(req.query.deleteScans) === "true";
  const project = await findOwnProject(req);

  let scansRemoved = 0;
  let scansDetached = 0;

  if (alsoDeleteScans) {
    const scanIds = await Scan.distinct("_id", {
      user: req.user._id,
      project: project._id,
    });

    await Finding.deleteMany({ user: req.user._id, scan: { $in: scanIds } });
    const result = await Scan.deleteMany({ user: req.user._id, project: project._id });
    scansRemoved = result.deletedCount;
  } else {
    // The scans are kept. They just do not belong to a project any more.
    const result = await Scan.updateMany(
      { user: req.user._id, project: project._id },
      { $set: { project: null } }
    );
    scansDetached = result.modifiedCount;
  }

  await project.deleteOne();

  res.json({
    success: true,
    message: "Project deleted",
    scansRemoved,
    scansDetached,
  });
});

// PUT /api/scans/:id/project   body: { project: "<id>" } or { project: null }
// The whole chain of re-scans (v1, v2, v3...) moves together.
const assignScan = asyncHandler(async (req, res) => {
  const scan = await Scan.findOne({
    _id: req.params.id,
    user: req.user._id,
  }).select("rootScan");

  if (!scan) {
    throw new AppError("Scan not found.", 404);
  }

  let project = null;

  if (req.body.project) {
    project = await Project.findOne({ _id: req.body.project, user: req.user._id });

    if (!project) {
      throw new AppError("Project not found.", 404);
    }
  }

  const rootId = scan.rootScan || scan._id;

  const result = await Scan.updateMany(
    { user: req.user._id, $or: [{ _id: rootId }, { rootScan: rootId }] },
    { $set: { project: project ? project._id : null } }
  );

  res.json({
    success: true,
    project: project ? { _id: project._id, name: project.name } : null,
    updated: result.matchedCount,
  });
});

module.exports = {
  createProject,
  listProjects,
  getProject,
  updateProject,
  deleteProject,
  assignScan,
};