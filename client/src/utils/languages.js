// Languages the editor knows about.
// Only languages with supported: true can be analyzed (more come later).
export const LANGUAGES = [
  {
    id: "javascript",
    label: "JavaScript",
    monaco: "javascript",
    extensions: [".js", ".jsx", ".mjs", ".cjs"],
    supported: true
  },
  {
    id: "typescript",
    label: "TypeScript",
    monaco: "typescript",
    extensions: [".ts", ".tsx"],
    supported: false
  },
  {
    id: "python",
    label: "Python",
    monaco: "python",
    extensions: [".py"],
    supported: false
  },
  {
    id: "java",
    label: "Java",
    monaco: "java",
    extensions: [".java"],
    supported: false
  },
];

export function getLanguage(id) {
  return LANGUAGES.find((language) => language.id === id) || LANGUAGES[0];
}

// Uploaded files bigger than this are rejected (200 KB)
export const MAX_FILE_SIZE_BYTES = 200 * 1024;

// Starter code with intentional problems, so you have something to test with
export const SAMPLE_CODE = `// Sample code with intentional problems for testing CodeSentinel
const apiKey = "demo-key-12345"; // hard-coded secret

function calculateTotal(items) {
  let total = 0;
  let unused = 42;

  for (var i = 0; i <= items.length; i++) {
    total += items[i].price;
  }

  return totl; // typo: undefined variable
}

function runUserCode(input) {
  return eval(input); // unsafe
}

if (calculateTotal([]) == "0") {
  console.log("Total is zero");
}
`;