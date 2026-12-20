const { body, param } = require("express-validator");

const explainRules = [
  param("id").isMongoId().withMessage("Invalid scan id"),

  body("findingIds")
    .isArray({ min: 1, max: 10 })
    .withMessage("findingIds must be a list of 1 to 10 finding ids"),

  body("findingIds.*").isMongoId().withMessage("Each finding id must be valid"),

  body("regenerate")
    .optional()
    .isBoolean()
    .withMessage("regenerate must be true or false")
    .toBoolean(),
];

module.exports = { explainRules };