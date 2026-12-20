// Runs when no route matches the request
function notFound(req, res, next) {
  res.status(404);
  next(new Error(`Route not found: ${req.method} ${req.originalUrl}`));
}

// Runs whenever an error happens anywhere in the app
// (Express knows it is an error handler because it has 4 parameters)
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let statusCode =
    err.statusCode ||
    (res.statusCode && res.statusCode !== 200 ? res.statusCode : 500);
  let message = err.message || "Something went wrong on the server.";

  // Broken JSON sent by the client
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    statusCode = 400;
    message = "Invalid JSON in request body.";
  }

  // Mongoose validation failed (for example, name too short)
  if (err.name === "ValidationError" && err.errors) {
    statusCode = 400;
    message = Object.values(err.errors)
      .map((item) => item.message)
      .join(", ");
  }

  // Duplicate value in a unique field (for example, same email twice)
  if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyValue || {})[0] || "value";
    message = `This ${field} already exists.`;
  }

  // Wrong type of ID (for example, /api/projects/abc)
  if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid ${err.path}.`;
  }

  // Bad or expired token
  if (err.name === "JsonWebTokenError" || err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Invalid or expired token. Please log in again.";
  }

  const isProduction = process.env.NODE_ENV === "production";

  // Log unexpected server errors so we can see them in the terminal
  if (statusCode >= 500) {
    console.error("Server error:", err);
  }

  // Never leak internal details of unexpected errors in production
  if (isProduction && statusCode >= 500) {
    message = "Internal server error.";
  }

  res.status(statusCode).json({
    success: false,
    message,
    stack: isProduction ? undefined : err.stack,
  });
}

module.exports = { notFound, errorHandler };