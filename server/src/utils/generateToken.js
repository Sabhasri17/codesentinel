const jwt = require("jsonwebtoken");
const env = require("../config/env");

// Creates a signed token that proves "this user is logged in"
function generateToken(userId) {
  return jwt.sign({ id: userId }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

module.exports = generateToken;