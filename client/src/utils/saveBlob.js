// Saves a Blob (a file made in memory) to the user's computer
export function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();

  // Free the memory after the download has started
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// The same name the server uses: codesentinel-report-<file>-v<version>.<extension>
export function reportFileName(fileName, version, extension) {
  const base =
    String(fileName || "")
      .replace(/\.[^.]*$/, "")
      .replace(/[^A-Za-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "scan";

  return `codesentinel-report-${base}-v${version || 1}.${extension}`;
}