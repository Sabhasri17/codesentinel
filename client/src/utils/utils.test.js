import { describe, expect, test } from "vitest";
import { clearToken, getToken, setToken } from "../services/tokenStorage";
import { formatDateTime } from "./formatDate";
import { getErrorMessage } from "./getErrorMessage";
import { LANGUAGES, MAX_FILE_SIZE_BYTES, SAMPLE_CODE, getLanguage } from "./languages";

describe("getErrorMessage", () => {
  test("joins the list of validation errors", () => {
    const error = {
      response: {
        data: {
          message: "Validation failed",
          errors: [{ message: "Name is too short" }, { message: "Email is not valid" }],
        },
      },
    };

    expect(getErrorMessage(error)).toBe("Name is too short. Email is not valid");
  });

  test("uses the message sent by the server", () => {
    const error = { response: { data: { message: "Scan not found." } } };

    expect(getErrorMessage(error)).toBe("Scan not found.");
  });

  test("explains that the server cannot be reached", () => {
    expect(getErrorMessage({ message: "Network Error" })).toMatch(/cannot reach the server/i);
  });

  test("falls back to a general message", () => {
    expect(getErrorMessage({ response: { status: 500, data: {} } })).toBe(
      "Something went wrong. Please try again."
    );
  });
});

describe("formatDateTime", () => {
  test("shows a dash when there is no date", () => {
    expect(formatDateTime(null)).toBe("—");
    expect(formatDateTime(undefined)).toBe("—");
  });

  test("formats a real date", () => {
    const text = formatDateTime("2026-03-05T10:30:00.000Z");

    expect(text).toContain("2026");
    expect(text).not.toMatch(/invalid/i);
  });
});

describe("languages", () => {
  test("only JavaScript can be analyzed for now", () => {
    expect(LANGUAGES.filter((item) => item.supported).map((item) => item.id)).toEqual([
      "javascript"
    ]);
  });

  test("getLanguage finds a language and falls back to JavaScript", () => {
    expect(getLanguage("python").id).toBe("python");
    expect(getLanguage("unknown").id).toBe("javascript");
  });

  test("the upload limit is 200 KB", () => {
    expect(MAX_FILE_SIZE_BYTES).toBe(200 * 1024);
  });

  test("the sample code has problems to find", () => {
    expect(SAMPLE_CODE).toContain("eval(input)");
    expect(SAMPLE_CODE).toContain("totl");
  });
});

describe("token storage", () => {
  test("saves, reads and removes the token", () => {
    expect(getToken()).toBeNull();

    setToken("abc");
    expect(getToken()).toBe("abc");
    expect(localStorage.getItem("codesentinel_token")).toBe("abc");

    clearToken();
    expect(getToken()).toBeNull();
  });
});