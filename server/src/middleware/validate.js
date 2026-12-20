const { validationResult } = require("express-validator");

function validate(req, res, next) {
  const errors = validationResult(req);

  if (errors.isEmpty()) {
    return next();
  }

  const details = errors.array().map((error) => ({
    field: error.path || error.param,
    message: error.msg,
  }));

  return res.status(400).json({
    success: false,
    message: "Validation failed",
    errors: details,
  });
}

module.exports = validate;
