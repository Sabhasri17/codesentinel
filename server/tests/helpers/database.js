const dns = require("dns");
const mongoose = require("mongoose");

// Same DNS fix as in src/config/db.js (some networks block the Atlas lookup)
dns.setServers(["8.8.8.8", "1.1.1.1"]);

function assertTestDatabase() {
  const name = mongoose.connection.name;

  if (!name || !name.endsWith("_test")) {
    throw new Error(
      `Refusing to run: the database "${name}" is not a test database. Its name must end with _test.`
    );
  }
}

async function connectTestDatabase() {
  const uri = process.env.MONGODB_URI_TEST;

  if (!uri) {
    throw new Error(
      "MONGODB_URI_TEST is missing in server/.env. Copy MONGODB_URI and change the database name to codesentinel_test."
    );
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });

  try {
    assertTestDatabase();
  } catch (error) {
    await mongoose.disconnect();
    throw error;
  }
}

// Deletes the data of every collection (only allowed on a _test database)
async function clearDatabase() {
  assertTestDatabase();
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

async function closeDatabase() {
  await mongoose.disconnect();
}

module.exports = { connectTestDatabase, clearDatabase, closeDatabase };