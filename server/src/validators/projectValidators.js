const { body, param, query } = require("express-validator");

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

const projectIdRules = [param("id").isMongoId().withMessage("Invalid project id")];

const createProjectRules = [
  body("name")
    .isString()
    .withMessage("Name must be text")
    .bail()
    .trim()
    .isLength({ min: 2, max: 60 })
    .withMessage("Name must be between 2 and 60 characters"),

  body("description")
    .optional()
    .isString()
    .withMessage("Description must be text")
    .bail()
    .trim()
    .isLength({ max: 300 })
    .withMessage("Description must be at most 300 characters"),
];

// Both fields are optional here. The controller checks that at least one is sent.
const updateProjectRules = [
  param("id").isMongoId().withMessage("Invalid project id"),

  body("name")
    .optional()
    .isString()
    .withMessage("Name must be text")
    .bail()
    .trim()
    .isLength({ min: 2, max: 60 })
    .withMessage("Name must be between 2 and 60 characters"),

  body("description")
    .optional()
    .isString()
    .withMessage("Description must be text")
    .bail()
    .trim()
    .isLength({ max: 300 })
    .withMessage("Description must be at most 300 characters"),
];

const deleteProjectRules = [
  param("id").isMongoId().withMessage("Invalid project id"),
  query("deleteScans")
    .optional()
    .isBoolean()
    .withMessage("deleteScans must be true or false"),
];

const listProjectsRules = [
  query("search")
    .optional()
    .isString()
    .withMessage("search must be text")
    .bail()
    .isLength({ max: 60 })
    .withMessage("search is too long"),
];

// Body of POST /api/scans: the project is optional
const scanProjectRule = [
  body("project")
    .optional()
    .isMongoId()
    .withMessage("project must be a valid project id"),
];

// Body of PUT /api/scans/:id/project: a project id, or null to remove the project
const assignRules = [
  param("id").isMongoId().withMessage("Invalid scan id"),
  body("project")
    .custom(
      (value) => value === null || (typeof value === "string" && OBJECT_ID.test(value))
    )
    .withMessage("project must be a project id or null"),
];

module.exports = {
  projectIdRules,
  createProjectRules,
  updateProjectRules,
  deleteProjectRules,
  listProjectsRules,
  scanProjectRule,
  assignRules,
};