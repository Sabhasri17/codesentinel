const { body, param, query } = require("express-validator");
const {
  MAX_CODE_LENGTH,
  SEVERITIES,
  KINDS,
  CATEGORIES,
} = require("../services/analysis/constants");
const { getSupportedLanguages } = require("../services/analysis");

const supportedLanguages = getSupportedLanguages();

const createScanRules = [
  body("code")
    .isString()
    .withMessage("Code must be text")
    .bail()
    .custom((value) => value.trim().length > 0)
    .withMessage("Code cannot be empty")
    .bail()
    .isLength({ max: MAX_CODE_LENGTH })
    .withMessage(`Code must be at most ${MAX_CODE_LENGTH} characters`),

  body("language")
    .optional()
    .isString()
    .withMessage("Language must be text")
    .bail()
    .isIn(supportedLanguages)
    .withMessage(
      `Language is not supported yet. Supported: ${supportedLanguages.join(", ")}`
    ),

  body("fileName")
    .optional()
    .isString()
    .withMessage("File name must be text")
    .bail()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage("File name must be between 1 and 100 characters"),
];

const scanIdRules = [param("id").isMongoId().withMessage("Invalid scan id")];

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
    .isIn(supportedLanguages)
    .withMessage("Unknown language"),
];

const findingsRules = [
  ...scanIdRules,
  query("severity")
    .optional()
    .isString()
    .bail()
    .isIn(SEVERITIES)
    .withMessage(`severity must be one of: ${SEVERITIES.join(", ")}`),
  query("kind")
    .optional()
    .isString()
    .bail()
    .isIn(KINDS)
    .withMessage(`kind must be one of: ${KINDS.join(", ")}`),
  query("category")
    .optional()
    .isString()
    .bail()
    .isIn(CATEGORIES)
    .withMessage(`category must be one of: ${CATEGORIES.join(", ")}`),
];

module.exports = {
  createScanRules,
  scanIdRules,
  listScansRules,
  findingsRules,
};