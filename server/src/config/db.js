const dns = require("dns");
const mongoose = require("mongoose");
const env = require("./env");

// Some networks block the default DNS lookup that MongoDB Atlas needs.
// Using Google and Cloudflare DNS fixes the "querySrv ECONNREFUSED" error.
dns.setServers(["8.8.8.8", "1.1.1.1"]);

async function connectDB() {
  try {
    const connection = await mongoose.connect(env.mongoUri, {
      serverSelectionTimeoutMS: 10000, // give up after 10 seconds
    });

    console.log(
      `MongoDB connected: host=${connection.connection.host}, database=${connection.connection.name}`
    );
  } catch (error) {
    console.error("MongoDB connection failed:", error.message);
    process.exit(1);
  }

  // Helpful messages if the connection changes later
  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB disconnected.");
  });

  mongoose.connection.on("reconnected", () => {
    console.log("MongoDB reconnected.");
  });
}

module.exports = connectDB;