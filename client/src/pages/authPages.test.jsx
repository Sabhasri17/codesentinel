import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { GuestRoute } from "../components/RouteGuards";
import { loginUser, registerUser } from "../services/authService";
import { makeUser } from "../test/fixtures";
import { renderWithProviders } from "../test/utils";
import LoginPage from "./LoginPage";
import RegisterPage from "./RegisterPage";

vi.mock("../services/authService", () => ({
  registerUser: vi.fn(),
  loginUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));

const authRoutes = (
  <Routes>
    <Route element={<GuestRoute />}>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
    </Route>
    <Route path="/dashboard" element={<p>Dashboard reached</p>} />
  </Routes>
);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("login page", () => {
  test("asks for the email and the password", async () => {
    const user = userEvent.setup();
    renderWithProviders(authRoutes, { route: "/login" });

    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Please enter your email and password."
    );
    expect(loginUser).not.toHaveBeenCalled();
  });

  test("a correct login saves the token and opens the dashboard", async () => {
    const user = userEvent.setup();
    loginUser.mockResolvedValue({ token: "token-1", user: makeUser() });
    renderWithProviders(authRoutes, { route: "/login" });

    await user.type(screen.getByLabelText("Email"), "  sabha@example.com  ");
    await user.type(screen.getByLabelText("Password"), "Sentinel123");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByText("Dashboard reached")).toBeInTheDocument();
    expect(loginUser).toHaveBeenCalledWith({
      email: "sabha@example.com",
      password: "Sentinel123",
    });
    expect(localStorage.getItem("codesentinel_token")).toBe("token-1");
  });

  test("a wrong password shows the message from the server and saves no token", async () => {
    const user = userEvent.setup();
    loginUser.mockRejectedValue({
      response: { data: { message: "Invalid email or password." } },
    });
    renderWithProviders(authRoutes, { route: "/login" });

    await user.type(screen.getByLabelText("Email"), "sabha@example.com");
    await user.type(screen.getByLabelText("Password"), "WrongPass999");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password."
    );
    expect(localStorage.getItem("codesentinel_token")).toBeNull();
    expect(screen.queryByText("Dashboard reached")).not.toBeInTheDocument();
  });

  test("a stopped backend gives a clear message", async () => {
    const user = userEvent.setup();
    loginUser.mockRejectedValue(new Error("Network Error"));
    renderWithProviders(authRoutes, { route: "/login" });

    await user.type(screen.getByLabelText("Email"), "sabha@example.com");
    await user.type(screen.getByLabelText("Password"), "Sentinel123");
    await user.click(screen.getByRole("button", { name: "Log in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/cannot reach the server/i);
  });

  test("links to the register page", () => {
    renderWithProviders(authRoutes, { route: "/login" });

    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute(
      "href",
      "/register"
    );
  });
});

describe("register page", () => {
  async function fill(user, { name, email, password, confirm }) {
    if (name) await user.type(screen.getByLabelText("Name"), name);
    if (email) await user.type(screen.getByLabelText("Email"), email);
    if (password) await user.type(screen.getByLabelText("Password"), password);
    if (confirm) await user.type(screen.getByLabelText("Confirm password"), confirm);
    await user.click(screen.getByRole("button", { name: "Create account" }));
  }

  test.each([
    [
      "a name that is too short",
      { name: "S", email: "a@b.co", password: "Sentinel123", confirm: "Sentinel123" },
      "Name must be between 2 and 50 characters.",
    ],
    [
      "an email that is not valid",
      { name: "Sabha", email: "not-an-email", password: "Sentinel123", confirm: "Sentinel123" },
      "Please enter a valid email address.",
    ],
    [
      "a password that is too short",
      { name: "Sabha", email: "a@b.co", password: "short1", confirm: "short1" },
      "Password must be between 8 and 72 characters.",
    ],
    [
      "a password with no number",
      { name: "Sabha", email: "a@b.co", password: "onlyletters", confirm: "onlyletters" },
      "Password must contain at least one letter and one number.",
    ],
    [
      "passwords that do not match",
      { name: "Sabha", email: "a@b.co", password: "Sentinel123", confirm: "Sentinel124" },
      "Passwords do not match.",
    ],
  ])("rejects %s without calling the server", async (label, values, message) => {
    const user = userEvent.setup();
    renderWithProviders(authRoutes, { route: "/register" });

    await fill(user, values);

    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(registerUser).not.toHaveBeenCalled();
  });

  test("a valid form creates the account and opens the dashboard", async () => {
    const user = userEvent.setup();
    registerUser.mockResolvedValue({ token: "token-2", user: makeUser() });
    renderWithProviders(authRoutes, { route: "/register" });

    await fill(user, {
      name: "  Sabhasri  ",
      email: "sabha@example.com",
      password: "Sentinel123",
      confirm: "Sentinel123",
    });

    expect(await screen.findByText("Dashboard reached")).toBeInTheDocument();
    // The confirmation password is never sent to the server
    expect(registerUser).toHaveBeenCalledWith({
      name: "Sabhasri",
      email: "sabha@example.com",
      password: "Sentinel123",
    });
    expect(localStorage.getItem("codesentinel_token")).toBe("token-2");
  });

  test("an email that is already used shows the message from the server", async () => {
    const user = userEvent.setup();
    registerUser.mockRejectedValue({
      response: { data: { message: "An account with this email already exists." } },
    });
    renderWithProviders(authRoutes, { route: "/register" });

    await fill(user, {
      name: "Sabhasri",
      email: "sabha@example.com",
      password: "Sentinel123",
      confirm: "Sentinel123",
    });

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(/already exists/i)
    );
    expect(localStorage.getItem("codesentinel_token")).toBeNull();
  });
});