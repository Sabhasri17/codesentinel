const { code } = require("../helpers/testUtils");

// Code with a known problem. "expected" lists the rules that MUST be reported.
const vulnerableCases = [
  {
    name: "undefined variable",
    code: code("export function f() {", "  return missing;", "}"),
    expected: ["no-undef"],
  },
  {
    name: "unused variable",
    code: code("export function f() {", "  const unused = 1;", "  return 2;", "}"),
    expected: ["no-unused-vars"],
  },
  {
    name: "eval with user input",
    code: code("export function run(input) {", "  return eval(input);", "}"),
    expected: ["no-eval"],
  },
  {
    name: "new Function",
    code: code('export const make = new Function("a", "return a * 2");'),
    expected: ["no-new-func"],
  },
  {
    name: "loose equality",
    code: code("export function same(a, b) {", "  return a == b;", "}"),
    expected: ["eqeqeq"],
  },
  {
    name: "assignment to a constant",
    code: code("const limit = 1;", "limit = 2;", "export { limit };"),
    expected: ["no-const-assign"],
  },
  {
    name: "duplicate object key",
    code: code('export const config = { mode: "a", mode: "b" };'),
    expected: ["no-dupe-keys"],
  },
  {
    name: "unreachable code",
    code: code("export function f() {", "  return 1;", '  console.log("never");', "}"),
    expected: ["no-unreachable"],
  },
  {
    name: "syntax error",
    code: code("function ("),
    expected: ["syntax-error"],
  },
  {
    name: "deeply nested blocks",
    code: code(
      "export function classify(value) {",
      "  if (value > 0) {",
      "    if (value > 10) {",
      "      if (value > 100) {",
      "        if (value > 1000) {",
      "          if (value > 10000) {",
      '            return "huge";',
      "          }",
      "        }",
      "      }",
      "    }",
      "  }",
      '  return "other";',
      "}"
    ),
    expected: ["max-depth"],
  },
  {
    name: "hard-coded password",
    code: code('const password = "SuperSecret123";', "export { password };"),
    expected: ["cs/hardcoded-secret"],
  },
  {
    name: "SQL built with string joining",
    code: code(
      "export function findUser(db, name) {",
      `  return db.run("SELECT * FROM users WHERE name = '" + name + "'");`,
      "}"
    ),
    expected: ["cs/sql-string-concat"],
  },
  {
    name: "innerHTML assignment",
    code: code("export function show(element, html) {", "  element.innerHTML = html;", "}"),
    expected: ["cs/dom-inner-html"],
  },
  {
    name: "document.write",
    code: code("export function show(text) {", "  document.write(text);", "}"),
    expected: ["cs/document-write"],
  },
  {
    name: "off-by-one loop",
    code: code(
      "export function sum(items) {",
      "  let total = 0;",
      "  for (let i = 0; i <= items.length; i++) {",
      "    total += items[i];",
      "  }",
      "  return total;",
      "}"
    ),
    expected: ["cs/loop-off-by-one"],
  },
  {
    name: "duplicated code block",
    code: code(
      "export function printCustomerInvoice(data) {",
      "  const lines = [];",
      '  lines.push("Name: " + data.name);',
      '  lines.push("Address: " + data.address);',
      '  lines.push("Phone: " + data.phone);',
      '  lines.push("Email: " + data.email);',
      '  lines.push("Thank you for your business");',
      '  return lines.join("\\n");',
      "}",
      "",
      "export function printSupplierInvoice(data) {",
      "  const lines = [];",
      '  lines.push("Name: " + data.name);',
      '  lines.push("Address: " + data.address);',
      '  lines.push("Phone: " + data.phone);',
      '  lines.push("Email: " + data.email);',
      '  lines.push("Thank you for your business");',
      '  return lines.join("\\n");',
      "}"
    ),
    expected: ["cs/duplicate-code"],
  },
  {
    name: "two problems in one file",
    code: code(
      "export function run(input) {",
      "  eval(input);",
      "  return missing;",
      "}"
    ),
    expected: ["no-eval", "no-undef"],
  },
];

// The fixed version of a problem. "forbidden" lists rules that must NOT be reported.
const correctedCases = [
  {
    name: "JSON.parse instead of eval",
    code: code("export function parse(text) {", "  return JSON.parse(text);", "}"),
    forbidden: ["no-eval", "no-undef"],
  },
  {
    name: "variable is declared and used",
    code: code("export function f() {", "  const value = 1;", "  return value;", "}"),
    forbidden: ["no-undef", "no-unused-vars"],
  },
  {
    name: "strict equality",
    code: code("export function same(a, b) {", "  return a === b;", "}"),
    forbidden: ["eqeqeq"],
  },
  {
    name: "parameterized SQL query",
    code: code(
      "export function findUser(db, name) {",
      '  return db.run("SELECT * FROM users WHERE name = ?", [name]);',
      "}"
    ),
    forbidden: ["cs/sql-string-concat"],
  },
  {
    name: "textContent instead of innerHTML",
    code: code("export function show(element, text) {", "  element.textContent = text;", "}"),
    forbidden: ["cs/dom-inner-html"],
  },
  {
    name: "secret read from the environment",
    code: code("const password = process.env.DB_PASSWORD;", "export { password };"),
    forbidden: ["cs/hardcoded-secret"],
  },
  {
    name: "correct loop condition",
    code: code(
      "export function sum(items) {",
      "  let total = 0;",
      "  for (let i = 0; i < items.length; i++) {",
      "    total += items[i];",
      "  }",
      "  return total;",
      "}"
    ),
    forbidden: ["cs/loop-off-by-one"],
  },
  {
    name: "one shared function instead of duplicated code",
    code: code(
      "export function printInvoice(data, footer) {",
      "  const lines = [];",
      '  lines.push("Name: " + data.name);',
      '  lines.push("Address: " + data.address);',
      '  lines.push("Phone: " + data.phone);',
      "  lines.push(footer);",
      '  return lines.join("\\n");',
      "}"
    ),
    forbidden: ["cs/duplicate-code"],
  },
  {
    name: "flat logic instead of deep nesting",
    code: code(
      "export function classify(value) {",
      "  if (value > 10000) {",
      '    return "huge";',
      "  }",
      '  return "other";',
      "}"
    ),
    forbidden: ["max-depth"],
  },
  {
    name: "valid syntax",
    code: code("export function add(a, b) {", "  return a + b;", "}"),
    forbidden: ["syntax-error"],
  },
];

module.exports = { vulnerableCases, correctedCases };