// Looks for secrets in the files that Git would upload.
// Run it from the project root, after "git init":   node scripts/checkSecrets.js
// It prints only the file name and the line number, never the secret itself.

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.join(__dirname, "..");

// A placeholder such as <password> or YOUR_PASSWORD is not a secret
const PLACEHOLDER = /^(<.*>|YOUR_.*|PASSWORD|xxx+|\*+|.*placeholder.*)$/i;

const PATTERNS = [
  {
    name: "MongoDB connection string with a password",
    regex: /mongodb(?:\+srv)?:\/\/([^:\s/@]+):([^@\s]+)@/,
    isSecret: (match) => !PLACEHOLDER.test(match[2]),
  },
  {
    name: "Google API key",
    regex: /AIza[0-9A-Za-z_-]{35}/,
    isSecret: () => true,
  },
  {
    name: "Anthropic API key",
    regex: /sk-ant-[A-Za-z0-9_-]{20,}/,
    isSecret: () => true,
  },
  {
    name: "Login token (JWT)",
    regex: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
    isSecret: () => true,
  },
  {
    name: "Private key",
    regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    isSecret: () => true,
  },
  {
    name: "Long JWT_SECRET value",
    regex: /JWT_SECRET\s*=\s*[0-9a-fA-F]{40,}/,
    isSecret: () => true,
  },
];

function listFiles() {
  // Tracked files plus new files that are not ignored: exactly what "git add ." would add
  const result = spawnSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard"],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 50 * 1024 * 1024 }
  );

  if (result.error || result.status !== 0) {
    console.error('Git is not ready. Run "git init" in the project folder first.');
    process.exit(2);
  }

  return result.stdout.split("\n").filter(Boolean);
}

function main() {
  const files = listFiles();
  const problems = [];
  let checked = 0;

  for (const relative of files) {
    const full = path.join(ROOT, relative);

    let text;
    try {
      const stat = fs.statSync(full);
      if (!stat.isFile() || stat.size > 2 * 1024 * 1024) continue;
      text = fs.readFileSync(full, "utf8");
    } catch {
      continue;
    }

    if (text.slice(0, 8000).includes("\u0000")) continue; // a binary file

    checked++;

    text.split(/\r?\n/).forEach((line, index) => {
      for (const pattern of PATTERNS) {
        const match = pattern.regex.exec(line);
        if (match && pattern.isSecret(match)) {
          problems.push(`${relative.replace(/\\/g, "/")}:${index + 1}  ${pattern.name}`);
        }
      }
    });

    if (/(^|[\\/])\.env(\.[^\\/]+)?$/.test(relative) && !/\.env\.example$/.test(relative)) {
      problems.push(`${relative.replace(/\\/g, "/")}  an environment file would be uploaded`);
    }
  }

  console.log(`Files checked: ${checked}`);

  if (problems.length === 0) {
    console.log("No secrets found.");
    return;
  }

  console.log("\nPossible secrets (fix these before you push):\n");
  problems.forEach((problem) => console.log(`  ${problem}`));
  console.log(
    "\nIf a real secret was ever pushed, change it (new password, new key). Deleting the file is not enough."
  );
  process.exit(1);
}

main();