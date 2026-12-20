import { afterEach, describe, expect, test, vi } from "vitest";
import api from "./api";
import { getToken, setToken } from "./tokenStorage";

const originalAdapter = api.defaults.adapter;

// A fake network: it records the request and answers without any real server
function fakeServer(status = 200) {
  const sent = [];

  api.defaults.adapter = async (config) => {
    sent.push(config);

    if (status >= 400) {
      const error = new Error(`Request failed with status ${status}`);
      error.config = config;
      error.response = { status, data: { message: "failed" }, headers: {}, config };
      throw error;
    }

    return { data: { ok: true }, status, statusText: "OK", headers: {}, config };
  };

  return sent;
}

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe("api client", () => {
  test("adds the login token to every request", async () => {
    const sent = fakeServer();
    setToken("abc.def.ghi");

    await api.get("/health");

    expect(sent[0].headers.get("Authorization")).toBe("Bearer abc.def.ghi");
  });

  test("sends no Authorization header when nobody is logged in", async () => {
    const sent = fakeServer();

    await api.get("/health");

    expect(sent[0].headers.get("Authorization")).toBeFalsy();
  });

  test("a 401 with a saved token logs the user out", async () => {
    fakeServer(401);
    setToken("expired-token");
    const listener = vi.fn();
    window.addEventListener("auth:logout", listener);

    await expect(api.get("/auth/me")).rejects.toBeTruthy();

    window.removeEventListener("auth:logout", listener);
    expect(getToken()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  test("a 401 without a token (wrong password) does not trigger a logout", async () => {
    fakeServer(401);
    const listener = vi.fn();
    window.addEventListener("auth:logout", listener);

    await expect(api.post("/auth/login", {})).rejects.toBeTruthy();

    window.removeEventListener("auth:logout", listener);
    expect(listener).not.toHaveBeenCalled();
  });

  test("other errors keep the token", async () => {
    fakeServer(500);
    setToken("still-valid");

    await expect(api.get("/scans")).rejects.toBeTruthy();

    expect(getToken()).toBe("still-valid");
  });
});