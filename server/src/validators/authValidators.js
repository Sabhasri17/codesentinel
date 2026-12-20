const { body } = require("express-validator");

const registerRules = [
  body("name")
    .isString()
    .withMessage("Name must be text")
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage("Name must be between 2 and 50 characters"),

  body("email")
    .isString()
    .withMessage("Email must be text")
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage("Please enter a valid email address"),

  body("password")
    .isString()
    .withMessage("Password must be text")
    .isLength({ min: 8, max: 72 })
    .withMessage("Password must be between 8 and 72 characters")
    .matches(/[A-Za-z]/)
    .withMessage("Password must contain at least one letter")
    .matches(/\d/)
    .withMessage("Password must contain at least one number"),
];

const loginRules = [
  body("email")
    .isString()
    .withMessage("Email must be text")
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage("Please enter a valid email address"),

  body("password")
    .isString()
    .withMessage("Password must be text")
    .notEmpty()
    .withMessage("Password is required"),
];

module.exports = { registerRules, loginRules };