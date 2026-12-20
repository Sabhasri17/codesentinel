// sample1.js: intentionally buggy and insecure code for testing CodeSentinel

const apiKey = "demo-key-12345";
const dbPassword = "changeme123";

function calculateTotal(items) {
  let total = 0;
  let unused = 42;

  for (var i = 0; i <= items.length; i++) {
    total += items[i].price;
  }

  return totl;
}

function runUserCode(input) {
  return eval(input);
}

function findUser(db, name) {
  const query = "SELECT * FROM users WHERE name = '" + name + "'";
  return db.run(query);
}

function showMessage(message) {
  document.getElementById("output").innerHTML = message;
}

function printCustomerInvoice(data) {
  const lines = [];
  lines.push("Name: " + data.name);
  lines.push("Address: " + data.address);
  lines.push("Phone: " + data.phone);
  lines.push("Email: " + data.email);
  lines.push("Thank you for your business");
  return lines.join("\n");
}

function printSupplierInvoice(data) {
  const lines = [];
  lines.push("Name: " + data.name);
  lines.push("Address: " + data.address);
  lines.push("Phone: " + data.phone);
  lines.push("Email: " + data.email);
  lines.push("Thank you for your business");
  return lines.join("\n");
}

function classify(value) {
  if (value > 0) {
    if (value > 10) {
      if (value > 100) {
        if (value > 1000) {
          if (value > 10000) {
            return "huge";
          }
        }
      }
    }
  }
  return "other";
}

if (calculateTotal([]) == "0") {
  console.log("Total is zero");
}

export {
  calculateTotal,
  runUserCode,
  findUser,
  showMessage,
  printCustomerInvoice,
  printSupplierInvoice,
  classify,
};