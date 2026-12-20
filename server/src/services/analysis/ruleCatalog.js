// Our own description of every rule we report.
// severity: critical | warning | suggestion
// kind: confirmed (the analyzer is sure) | potential (a human should check)

function rule(title, severity, category, explanation, kind = "confirmed") {
  return { title, severity, category, kind, explanation };
}

const RULES = {
  // ----- Syntax -----
  "syntax-error": rule(
    "Syntax error",
    "critical",
    "syntax",
    "The code cannot be parsed. The JavaScript engine will refuse to run it until the syntax is fixed."
  ),

  // ----- Bugs (ESLint recommended rules) -----
  "no-undef": rule(
    "Undefined variable",
    "critical",
    "bug",
    "The name is used but never declared in this scope and is not a known global. At runtime this throws a ReferenceError."
  ),
  "no-unused-vars": rule(
    "Unused variable",
    "warning",
    "maintainability",
    "A variable, function or parameter is declared but never used. Unused code is harder to read and can hide typos or unfinished logic."
  ),
  "no-const-assign": rule(
    "Assignment to a constant",
    "critical",
    "bug",
    "A variable declared with const is given a new value. This throws a TypeError at runtime."
  ),
  "no-dupe-keys": rule(
    "Duplicate object key",
    "warning",
    "bug",
    "The same key appears more than once in an object literal. Only the last value is kept, so earlier values are silently lost."
  ),
  "no-dupe-args": rule(
    "Duplicate parameter name",
    "critical",
    "bug",
    "A function has two parameters with the same name. This is a syntax error in strict mode."
  ),
  "no-duplicate-case": rule(
    "Duplicate case in switch",
    "warning",
    "bug",
    "Two case clauses have the same test value, so the second one can never run."
  ),
  "no-unreachable": rule(
    "Unreachable code",
    "warning",
    "bug",
    "Code placed after return, throw, break or continue can never run."
  ),
  "no-redeclare": rule(
    "Variable declared twice",
    "warning",
    "bug",
    "The same variable is declared more than once in the same scope. The later declaration can hide mistakes."
  ),
  "no-self-assign": rule(
    "Self assignment",
    "warning",
    "bug",
    "A value is assigned to itself. This has no effect and is usually a typing mistake."
  ),
  "no-cond-assign": rule(
    "Assignment inside a condition",
    "warning",
    "bug",
    "An assignment is used inside a condition. It is often a typo for a comparison (= instead of ===)."
  ),
  "no-constant-condition": rule(
    "Condition is always the same",
    "warning",
    "bug",
    "The condition always gives the same result, so one branch never runs or a loop never ends."
  ),
  "no-empty": rule(
    "Empty block",
    "suggestion",
    "maintainability",
    "An empty block does nothing. Add code, or a comment that explains why it is empty."
  ),
  "no-fallthrough": rule(
    "Switch case falls through",
    "warning",
    "bug",
    "A switch case runs into the next case without a break. This is often a missing break statement."
  ),
  "no-func-assign": rule(
    "Function overwritten",
    "warning",
    "bug",
    "A function declaration is overwritten by an assignment, which is usually a mistake."
  ),
  "no-class-assign": rule(
    "Class overwritten",
    "warning",
    "bug",
    "A class is overwritten by an assignment, which is usually a mistake."
  ),
  "no-import-assign": rule(
    "Assignment to an import",
    "critical",
    "bug",
    "An imported binding is assigned a new value. Imports are read-only, so this throws a TypeError."
  ),
  "no-obj-calls": rule(
    "Calling a built-in object",
    "critical",
    "bug",
    "Built-in objects such as Math, JSON or Reflect are not functions. Calling them throws a TypeError."
  ),
  "use-isnan": rule(
    "Comparison with NaN",
    "critical",
    "bug",
    "Comparing a value with NaN is always false. Use Number.isNaN() instead."
  ),
  "valid-typeof": rule(
    "Invalid typeof comparison",
    "critical",
    "bug",
    "typeof is compared with a string that is not a valid type name, so the comparison can never succeed."
  ),
  "no-unsafe-negation": rule(
    "Unsafe negation",
    "warning",
    "bug",
    "The negation operator is applied to the left side of in or instanceof, which changes the meaning of the check."
  ),
  "no-unsafe-finally": rule(
    "Unsafe finally block",
    "warning",
    "bug",
    "Control flow statements inside finally can override a return or throw from the try block."
  ),
  "getter-return": rule(
    "Getter without return",
    "warning",
    "bug",
    "A getter does not return a value on every path, so it can return undefined."
  ),
  "no-sparse-arrays": rule(
    "Sparse array",
    "suggestion",
    "bug",
    "The array literal has empty slots, which is usually a stray comma."
  ),
  "no-prototype-builtins": rule(
    "Unsafe prototype method call",
    "suggestion",
    "bug",
    "Calling methods such as hasOwnProperty directly on an object can fail when the object has no prototype or overrides the method."
  ),
  "no-useless-escape": rule(
    "Useless escape character",
    "suggestion",
    "style",
    "An escape character is used where it is not needed."
  ),
  "no-extra-boolean-cast": rule(
    "Unnecessary boolean conversion",
    "suggestion",
    "style",
    "A value is converted to boolean in a place where it is already treated as one."
  ),
  "no-case-declarations": rule(
    "Declaration inside case",
    "warning",
    "bug",
    "A let, const or function declared directly in a case clause is visible to other cases, which can cause errors."
  ),
  "no-empty-pattern": rule(
    "Empty destructuring pattern",
    "warning",
    "bug",
    "A destructuring pattern is empty and extracts nothing."
  ),
  "no-global-assign": rule(
    "Assignment to a read-only global",
    "critical",
    "bug",
    "A read-only global variable is being overwritten."
  ),
  "no-shadow-restricted-names": rule(
    "Restricted name used",
    "warning",
    "bug",
    "A name such as undefined, NaN or Infinity is used as a variable name."
  ),
  "no-this-before-super": rule(
    "this used before super()",
    "critical",
    "bug",
    "this is used before super() is called in a constructor, which throws a ReferenceError."
  ),
  "constructor-super": rule(
    "Invalid super() call",
    "critical",
    "bug",
    "A derived class constructor does not call super() correctly."
  ),
  "no-loss-of-precision": rule(
    "Number loses precision",
    "warning",
    "bug",
    "The number literal cannot be stored exactly and loses precision."
  ),
  "no-misleading-character-class": rule(
    "Misleading character class",
    "warning",
    "bug",
    "A character class in a regular expression contains characters made of several code points, so it may not match as expected."
  ),
  "no-async-promise-executor": rule(
    "Async Promise executor",
    "warning",
    "bug",
    "An async function is used as a Promise executor. Errors thrown inside it are not handled by the promise."
  ),
  "no-dupe-class-members": rule(
    "Duplicate class member",
    "warning",
    "bug",
    "A class has two members with the same name. The last one replaces the others."
  ),
  "no-dupe-else-if": rule(
    "Duplicate condition in if / else if",
    "warning",
    "bug",
    "The same condition appears twice in an if / else if chain, so the second branch never runs."
  ),
  "no-delete-var": rule(
    "delete used on a variable",
    "warning",
    "bug",
    "delete is used on a variable, which is not allowed."
  ),
  "no-octal": rule(
    "Octal number literal",
    "warning",
    "bug",
    "An octal number literal is used. It is easy to confuse with a decimal number."
  ),
  "no-with": rule(
    "with statement",
    "warning",
    "bug",
    "The with statement is deprecated and not allowed in strict mode. It makes code hard to reason about."
  ),

  // ----- Security (ESLint) -----
  "no-eval": rule(
    "Use of eval()",
    "critical",
    "security",
    "eval() runs text as code. If any part of that text comes from a user, an attacker can run their own code (code injection)."
  ),
  "no-implied-eval": rule(
    "Implied eval()",
    "critical",
    "security",
    "Passing a string to setTimeout, setInterval or similar functions makes them behave like eval(), which allows code injection."
  ),
  "no-new-func": rule(
    "Use of new Function()",
    "critical",
    "security",
    "new Function() builds code from a string, like eval(), which allows code injection."
  ),
  "no-script-url": rule(
    "javascript: URL",
    "warning",
    "security",
    "javascript: URLs run code from a string and are a common source of cross-site scripting (XSS)."
  ),

  // ----- Bug-prone and style (ESLint) -----
  eqeqeq: rule(
    "Loose equality comparison",
    "warning",
    "bug",
    "== and != convert types before comparing, which gives surprising results (for example 0 == \"\" is true). Use === and !==."
  ),
  "no-var": rule(
    "Use of var",
    "suggestion",
    "style",
    "var is function-scoped and can be used before it is assigned. let and const are safer."
  ),
  "prefer-const": rule(
    "Use const instead of let",
    "suggestion",
    "style",
    "The variable is never reassigned, so const states that clearly."
  ),
  "no-shadow": rule(
    "Shadowed variable",
    "warning",
    "bug",
    "A variable has the same name as another variable in an outer scope, so the wrong one can be used by mistake."
  ),
  "no-use-before-define": rule(
    "Used before it is defined",
    "warning",
    "bug",
    "A variable or class is used before the line that defines it."
  ),
  "no-throw-literal": rule(
    "Throwing a non-Error value",
    "warning",
    "bug",
    "Only Error objects should be thrown, because they carry a stack trace."
  ),
  "no-return-assign": rule(
    "Assignment in return",
    "warning",
    "bug",
    "An assignment is used inside a return statement, which is often a typo for a comparison."
  ),
  "no-loop-func": rule(
    "Function created inside a loop",
    "warning",
    "bug",
    "A function created inside a loop uses variables that change on every pass, which can give unexpected results."
  ),
  "no-new-wrappers": rule(
    "Primitive wrapper object",
    "warning",
    "bug",
    "new String, new Number or new Boolean creates objects instead of primitive values and behaves unexpectedly in comparisons."
  ),
  "no-extend-native": rule(
    "Built-in object modified",
    "warning",
    "bug",
    "Built-in objects such as Array or Object are modified, which can break other code."
  ),
  "no-proto": rule(
    "Use of __proto__",
    "warning",
    "bug",
    "__proto__ is deprecated. Use Object.getPrototypeOf() and Object.setPrototypeOf()."
  ),
  "no-caller": rule(
    "Use of arguments.caller / callee",
    "warning",
    "bug",
    "arguments.caller and arguments.callee are deprecated and not allowed in strict mode."
  ),
  "no-multi-assign": rule(
    "Chained assignment",
    "suggestion",
    "style",
    "Chained assignments (a = b = c) are easy to misread and can create accidental globals."
  ),
  "no-nested-ternary": rule(
    "Nested ternary expression",
    "suggestion",
    "style",
    "Nested conditional expressions are hard to read. Use if / else instead."
  ),

  // ----- Complexity (ESLint) -----
  complexity: rule(
    "Function is too complex",
    "warning",
    "complexity",
    "The function has many branches (if, loops, case, &&, ||). It needs many tests and is hard to understand. Split it into smaller functions."
  ),
  "max-depth": rule(
    "Blocks nested too deeply",
    "warning",
    "complexity",
    "Blocks are nested too deeply. Deep nesting is hard to read. Use early returns or helper functions."
  ),
  "max-params": rule(
    "Too many parameters",
    "suggestion",
    "complexity",
    "The function takes many parameters, which makes calls hard to read. Consider passing an object."
  ),
  "max-lines-per-function": rule(
    "Function is too long",
    "suggestion",
    "complexity",
    "The function is very long. Long functions usually do more than one job and are hard to test."
  ),
  "max-nested-callbacks": rule(
    "Callbacks nested too deeply",
    "warning",
    "complexity",
    "Callbacks are nested too deeply. Use async / await or named functions."
  ),

  // ----- CodeSentinel pattern checks (heuristics, so "potential") -----
  "cs/hardcoded-secret": rule(
    "Possible hard-coded secret",
    "critical",
    "security",
    "A string that looks like a password, key or token is written directly in the source code. Anyone who can read the code can read the secret. Keep secrets in environment variables.",
    "potential"
  ),
  "cs/sql-string-concat": rule(
    "Possible SQL injection",
    "critical",
    "security",
    "An SQL query is built by joining text with a variable. If the variable contains user input, an attacker may change the query (SQL injection). Use parameterized queries.",
    "potential"
  ),
  "cs/dom-inner-html": rule(
    "Possible XSS through innerHTML",
    "warning",
    "security",
    "Assigning to innerHTML inserts text as HTML. If the value contains user input, it can run scripts (cross-site scripting). Use textContent or sanitize the value.",
    "potential"
  ),
  "cs/document-write": rule(
    "Use of document.write",
    "warning",
    "security",
    "document.write inserts raw HTML and is a common XSS risk. Use DOM methods instead.",
    "potential"
  ),
  "cs/loop-off-by-one": rule(
    "Possible off-by-one loop",
    "warning",
    "bug",
    "The loop runs while the index is less than or equal to the array length. The last pass reads an index that does not exist and gives undefined. Use < instead of <=.",
    "potential"
  ),

  // ----- Duplicate detector -----
  "cs/duplicate-code": rule(
    "Duplicated code block",
    "suggestion",
    "duplicate",
    "The same block of lines appears more than once (ignoring spaces). A fix must then be repeated in several places. Move the shared code into one function."
  ),
};

// Returns our description for a rule. Unknown rules get a safe default.
function getRuleInfo(ruleId) {
  return (
    RULES[ruleId] || {
      title: `Rule ${ruleId}`,
      severity: "warning",
      kind: "confirmed",
      category: "bug",
      explanation: `The rule "${ruleId}" reported this code. See the message for details.`,
    }
  );
}

module.exports = { getRuleInfo };