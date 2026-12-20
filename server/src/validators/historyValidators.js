const { body, param, query } = require("express-validator");
const { MAX_CODE_LENGTH } = require("../services/analysis/constants");
const { getSupportedLanguages } = require("../services/analysis");

const SORTS = ["newest", "oldest", "score-high", "score-low"];
const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

const rescanRules = [
  param("id").isMongoId().withMessage("Invalid scan id"),

  body("code")
    .isString()
    .withMessage("Code must be text")
    .bail()
    .custom((value) => value.trim().length > 0)
    .withMessage("Code cannot be empty")
    .bail()
    .isLength({ max: MAX_CODE_LENGTH })
    .withMessage(`Code must be at most ${MAX_CODE_LENGTH} characters`),
];

const compareRules = [
  query("from").isMongoId().withMessage("from must be a valid scan id"),
  query("to")
    .isMongoId()
    .withMessage("to must be a valid scan id")
    .bail()
    .custom((value, { req }) => value !== req.query.from)
    .withMessage("Please choose two different scans"),
];

const listScansRules = [
  query("page")
    .optional()
    .isInt({ min: 1, max: 10000 })
    .withMessage("page must be a number of 1 or more"),
  query("limit")
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage("limit must be between 1 and 50"),
  query("search")
    .optional()
    .isString()
    .withMessage("search must be text")
    .bail()
    .isLength({ max: 100 })
    .withMessage("search is too long"),
  query("language")
    .optional()
    .isString()
    .bail()
    .isIn(getSupportedLanguages())
    .withMessage("Unknown language"),
  query("sort")
    .optional()
    .isString()
    .bail()
    .isIn(SORTS)
    .withMessage(`sort must be one of: ${SORTS.join(", ")}`),
  query("critical")
    .optional()
    .isBoolean()
    .withMessage("critical must be true or false")
    .toBoolean(),
  query("project")
    .optional()
    .isString()
    .withMessage("project must be a project id or none")
    .bail()
    .custom((value) => value === "none" || OBJECT_ID.test(value))
    .withMessage("project must be a project id or none"),
];

module.exports = { rescanRules, compareRules, listScansRules };