import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { getCurrentUser } from "../services/authService";
import { signIn, renderWithProviders } from "../test/utils";
import { GuestRoute, ProtectedRoute } from "./RouteGuards";

vi.mock("../services/authService", () => ({
  registerUser: vi.fn(),
  loginUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));

const routes = (
  <Routes>
    <Route element={<GuestRoute />}>
      <Route path="/login" element={<p>Login page</p>} />
    </Route>
    <Route element={<ProtectedRoute />}>
      <Route path="/dashboard" element={<p>Secret dashboard</p>} />
    </Route>
  </Routes>
);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("route guards", () => {
  test("a logged-out visitor is sent to the login page", async () => {
    renderWithProviders(routes, { route: "/dashboard" });

    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(screen.queryByText("Secret dashboard")).not.toBeInTheDocument();
  });

  test("a logged-in user can open a protected page", async () => {
    signIn(getCurrentUser);
    renderWithProviders(routes, { route: "/dashboard" });

    expect(await screen.findByText("Secret dashboard")).toBeInTheDocument();
  });

  test("a logged-in user is sent away from the login page", async () => {
    signIn(getCurrentUser);
    renderWithProviders(routes, { route: "/login" });

    expect(await screen.findByText("Secret dashboard")).toBeInTheDocument();
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
  });

  test("a token the server refuses does not give access", async () => {
    localStorage.setItem("codesentinel_token", "bad-token");
    getCurrentUser.mockRejectedValue({ response: { status: 401 } });
    renderWithProviders(routes, { route: "/dashboard" });

    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(screen.queryByText("Secret dashboard")).not.toBeInTheDocument();
  });
});