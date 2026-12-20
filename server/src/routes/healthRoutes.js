const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

// Mongoose gives numbers for the connection state. We turn them into words.
const connectionStates = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

router.get("/", (req, res) => {
  const database = connectionStates[mongoose.connection.readyState];
  const isHealthy = database === "connected";

  res.status(isHealthy ? 200 : 503).json({
    success: isHealthy,
    status: isHealthy ? "ok" : "degraded",
    database,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

module.exports = router;