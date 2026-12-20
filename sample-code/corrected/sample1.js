// sample1.js (corrected): the same functions, written safely

const apiKey = process.env.API_KEY;

function createHeaders() {
  return { Authorization: `Bearer ${apiKey}` };
}

function calculateTotal(items) {
  let total = 0;

  for (let i = 0; i < items.length; i++) {
    total += items[i].price;
  }

  return total;
}

function parseUserData(input) {
  return JSON.parse(input);
}

function findUser(db, name) {
  return db.run("SELECT * FROM users WHERE name = ?", [name]);
}

function showMessage(message) {
  document.getElementById("output").textContent = message;
}

function formatInvoice(data, footer) {
  const lines = [];
  lines.push("Name: " + data.name);
  lines.push("Address: " + data.address);
  lines.push("Phone: " + data.phone);
  lines.push("Email: " + data.email);
  lines.push(footer);
  return lines.join("\n");
}

function classify(value) {
  if (value > 10000) {
    return "huge";
  }
  return "other";
}

if (calculateTotal([]) === 0) {
  console.log("Total is zero");
}

export {
  createHeaders,
  calculateTotal,
  parseUserData,
  findUser,
  showMessage,
  formatInvoice,
  classify,
};