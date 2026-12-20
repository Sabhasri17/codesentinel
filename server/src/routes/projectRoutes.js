const express = require("express");
const {
  createProject,
  listProjects,
  getProject,
  updateProject,
  deleteProject,
} = require("../controllers/projectController");
const { protect } = require("../middleware/authMiddleware");
const validate = require("../middleware/validate");
const {
  projectIdRules,
  createProjectRules,
  updateProjectRules,
  deleteProjectRules,
  listProjectsRules,
} = require("../validators/projectValidators");

const router = express.Router();

// Every project route needs a logged-in user
router.use(protect);

router.post("/", createProjectRules, validate, createProject);
router.get("/", listProjectsRules, validate, listProjects);
router.get("/:id", projectIdRules, validate, getProject);
router.put("/:id", updateProjectRules, validate, updateProject);
router.delete("/:id", deleteProjectRules, validate, deleteProject);

module.exports = router;