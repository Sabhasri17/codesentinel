const { param, query } = require("express-validator");

const FORMATS = ["html", "md"];

const reportRules = [
  param("id").isMongoId().withMessage("Invalid scan id"),
  query("format")
    .optional()
    .isString()
    .withMessage("format must be text")
    .bail()
    .isIn(FORMATS)
    .withMessage(`format must be one of: ${FORMATS.join(", ")}`),
];

module.exports = { reportRules };