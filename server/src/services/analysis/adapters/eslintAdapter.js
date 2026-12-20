const { Linter } = require("eslint");
const js = require("@eslint/js");

// Extra rules on top of ESLint's recommended rules
const EXTRA_RULES = {
  // security
  "no-eval": "error",
  "no-implied-eval": "error",
  "no-new-func": "error",
  "no-script-url": "error",
  "no-with": "error",

  // bug-prone code
  eqeqeq: ["warn", "always"],
  "no-shadow": "warn",
  "no-use-before-define": ["warn", { functions: false }],
  "no-throw-literal": "warn",
  "no-return-assign": "warn",
  "no-loop-func": "warn",
  "no-new-wrappers": "warn",
  "no-extend-native": "warn",
  "no-proto": "warn",
  "no-caller": "error",

  // style
  "no-var": "warn",
  "prefer-const": "warn",
  "no-multi-assign": "warn",
  "no-nested-ternary": "warn",

  // complexity
  complexity: ["warn", 10],
  "max-depth": ["warn", 4],
  "max-params": ["warn", 5],
  "max-lines-per-function": [
    "warn",
    { max: 60, skipBlankLines: true, skipComments: true },
  ],
  "max-nested-callbacks": ["warn", 3],
};

let cachedSetup = null;

// Builds the ESLint setup once and reuses it
async function getSetup() {
  if (cachedSetup) return cachedSetup;

  // "globals" is loaded with import() so it works whether it is CommonJS or ESM
  const globalsModule = await import("globals");
  const globals = globalsModule.default || globalsModule;

  const languageOptions = {
    ecmaVersion: "latest",
    sourceType: "module",
    globals: { ...globals.browser, ...globals.node },
    parserOptions: { ecmaFeatures: { jsx: true } },
  };

  cachedSetup = {
    linter: new Linter({ configType: "flat" }),
    findingsConfig: [
      {
        languageOptions,
        rules: { ...js.configs.recommended.rules, ...EXTRA_RULES },
      },
    ],
    // Maximum 0 makes ESLint report the complexity of EVERY function,
    // so we can measure it (we do not show these as findings)
    complexityConfig: [{ languageOptions, rules: { complexity: ["warn", 0] } }],
  };

  return cachedSetup;
}

function collectComplexity(linter, config, code) {
  const messages = linter.verify(code, config, { filename: "input.js" });

  const values = messages
    .map((message) => /complexity of (\d+)/.exec(message.message || ""))
    .filter(Boolean)
    .map((match) => Number(match[1]));

  if (values.length === 0) {
    return { functionCount: 0, maxComplexity: 0, averageComplexity: 0 };
  }

  const total = values.reduce((sum, value) => sum + value, 0);

  return {
    functionCount: values.length,
    maxComplexity: Math.max(...values),
    averageComplexity: Math.round((total / values.length) * 100) / 100,
  };
}

module.exports = {
  name: "eslint",
  version: Linter.version || "unknown",

  async run({ code }) {
    const { linter, findingsConfig, complexityConfig } = await getSetup();

    // The code is only parsed and checked. It is never executed.
    const messages = linter.verify(code, findingsConfig, {
      filename: "input.js",
    });

    const findings = [];

    for (const message of messages) {
      const line = message.line || 1;
      const column = message.column || 1;

      if (message.fatal) {
        findings.push({
          ruleId: "syntax-error",
          source: "eslint",
          message: String(message.message).replace(/^Parsing error:\s*/, ""),
          line,
          column,
          endLine: message.endLine || line,
          endColumn: message.endColumn || column,
        });
        continue;
      }

      // Messages without a rule id (for example unused directives) are skipped
      if (!message.ruleId) continue;

      findings.push({
        ruleId: message.ruleId,
        source: "eslint",
        message: message.message,
        line,
        column,
        endLine: message.endLine || line,
        endColumn: message.endColumn || column,
      });
    }

    const metrics = collectComplexity(linter, complexityConfig, code);

    return { findings, metrics };
  },
};