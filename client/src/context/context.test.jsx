import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import ThemeToggle from "../components/ThemeToggle";
import { getCurrentUser, loginUser } from "../services/authService";
import { makeUser } from "../test/fixtures";
import { signIn } from "../test/utils";
import { AuthProvider, useAuth } from "./AuthContext";
import { ThemeProvider } from "./ThemeContext";

vi.mock("../services/authService", () => ({
  registerUser: vi.fn(),
  loginUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));

function Probe() {
  const { user, loading, login, logout } = useAuth();

  return (
    <div>
      <p data-testid="state">
        {loading ? "loading" : user ? `user:${user.name}` : "anonymous"}
      </p>
      <button onClick={() => login({ email: "a@b.co", password: "Sentinel123" })}>
        do login
      </button>
      <button onClick={logout}>do logout</button>
    </div>
  );
}

const renderProbe = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );

beforeEach(() => {
  vi.resetAllMocks();
});

describe("theme", () => {
  test("starts dark, toggles, and remembers the choice", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    );

    expect(document.documentElement).toHaveAttribute("data-theme", "dark");

    await user.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(localStorage.getItem("codesentinel_theme")).toBe("light");

    await user.click(screen.getByRole("button", { name: "Switch to dark theme" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });

  test("uses the saved theme", () => {
    localStorage.setItem("codesentinel_theme", "light");
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    );

    expect(document.documentElement).toHaveAttribute("data-theme", "light");
  });

  test("ignores a saved value that is not a theme", () => {
    localStorage.setItem("codesentinel_theme", "pink");
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>
    );

    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });
});

describe("login state", () => {
  test("nobody is logged in when there is no token", async () => {
    renderProbe();

    expect(screen.getByTestId("state")).toHaveTextContent("anonymous");
    expect(getCurrentUser).not.toHaveBeenCalled();
  });

  test("a saved token loads the user", async () => {
    signIn(getCurrentUser, makeUser({ name: "Sabhasri" }));
    renderProbe();

    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent("user:Sabhasri")
    );
  });

  test("a token the server refuses is removed", async () => {
    localStorage.setItem("codesentinel_token", "bad-token");
    getCurrentUser.mockRejectedValue({ response: { status: 401 } });
    renderProbe();

    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("anonymous"));
    expect(localStorage.getItem("codesentinel_token")).toBeNull();
  });

  test("login saves the token and the user", async () => {
    const user = userEvent.setup();
    loginUser.mockResolvedValue({ token: "t1", user: makeUser({ name: "Sabha" }) });
    renderProbe();

    await user.click(screen.getByRole("button", { name: "do login" }));

    await waitFor(() => expect(screen.getByTestId("state")).toHaveTextContent("user:Sabha"));
    expect(localStorage.getItem("codesentinel_token")).toBe("t1");
  });

  test("logout removes the token and the user", async () => {
    const user = userEvent.setup();
    signIn(getCurrentUser, makeUser({ name: "Sabhasri" }));
    renderProbe();
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent("user:Sabhasri")
    );

    await user.click(screen.getByRole("button", { name: "do logout" }));

    expect(screen.getByTestId("state")).toHaveTextContent("anonymous");
    expect(localStorage.getItem("codesentinel_token")).toBeNull();
  });

  test("the auth:logout event (an expired token) logs the user out", async () => {
    signIn(getCurrentUser, makeUser({ name: "Sabhasri" }));
    renderProbe();
    await waitFor(() =>
      expect(screen.getByTestId("state")).toHaveTextContent("user:Sabhasri")
    );

    act(() => {
      window.dispatchEvent(new Event("auth:logout"));
    });

    expect(screen.getByTestId("state")).toHaveTextContent("anonymous");
  });
});