import { afterEach, describe, expect, test, vi } from "vitest";
import { getDownloadErrorMessage } from "./getErrorMessage";
import { reportFileName, saveBlob } from "./saveBlob";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("reportFileName", () => {
  test("uses the file name without its extension and adds the version", () => {
    expect(reportFileName("sample.js", 2, "html")).toBe("codesentinel-report-sample-v2.html");
  });

  test("removes characters that are not safe in a file name", () => {
    expect(reportFileName("my file (1).js", 1, "md")).toBe("codesentinel-report-my-file-1-v1.md");
    expect(reportFileName("../../evil.js", 1, "html")).toBe("codesentinel-report-evil-v1.html");
  });

  test("has a default name and version", () => {
    expect(reportFileName("", undefined, "html")).toBe("codesentinel-report-scan-v1.html");
  });
});

describe("saveBlob", () => {
  test("starts a download with the given name and frees the memory later", () => {
    vi.useFakeTimers();
    URL.createObjectURL = vi.fn(() => "blob:test");
    URL.revokeObjectURL = vi.fn();

    let downloadName;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function click() {
      downloadName = this.download;
    });

    saveBlob(new Blob(["x"]), "report.html");

    expect(downloadName).toBe("report.html");
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);

    vi.runAllTimers();

    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
  });
});

describe("getDownloadErrorMessage", () => {
  test("reads the message from a file answer", async () => {
    const error = {
      response: { data: new Blob([JSON.stringify({ message: "Scan not found." })]) },
    };

    expect(await getDownloadErrorMessage(error)).toBe("Scan not found.");
  });

  test("reads a list of validation errors from a file answer", async () => {
    const error = {
      response: {
        data: new Blob([JSON.stringify({ errors: [{ message: "format must be html or md" }] })]),
      },
    };

    expect(await getDownloadErrorMessage(error)).toBe("format must be html or md");
  });

  test("a file answer that is not JSON gives the general message", async () => {
    const error = { response: { status: 500, data: new Blob(["<html>oops</html>"]) } };

    expect(await getDownloadErrorMessage(error)).toBe("Something went wrong. Please try again.");
  });

  test("an error without an answer says the server cannot be reached", async () => {
    expect(await getDownloadErrorMessage(new Error("Network Error"))).toMatch(
      /cannot reach the server/i
    );
  });

  test("an ordinary answer works as before", async () => {
    const error = { response: { data: { message: "Not authorized. Please log in." } } };

    expect(await getDownloadErrorMessage(error)).toBe("Not authorized. Please log in.");
  });
});