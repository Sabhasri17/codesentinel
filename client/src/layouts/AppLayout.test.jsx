import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { ProtectedRoute } from "../components/RouteGuards";
import { getCurrentUser } from "../services/authService";
import { makeUser } from "../test/fixtures";
import { renderWithProviders, signIn } from "../test/utils";
import AppLayout from "./AppLayout";

vi.mock("../services/authService", () => ({
  registerUser: vi.fn(),
  loginUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));

const routes = (
  <Routes>
    <Route path="/login" element={<p>Login page</p>} />
    <Route element={<ProtectedRoute />}>
      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<p>Dashboard content</p>} />
      </Route>
    </Route>
  </Routes>
);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("app layout", () => {
  test("shows the navigation, the user name and the page", async () => {
    signIn(getCurrentUser, makeUser({ name: "Sabhasri C S" }));
    renderWithProviders(routes, { route: "/dashboard" });

    expect(await screen.findByText("Dashboard content")).toBeInTheDocument();
    expect(screen.getByText("Sabhasri C S")).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "Main navigation" });
        const links = Array.from(nav.querySelectorAll("a")).map((link) => ({
      text: link.textContent,
      href: link.getAttribute("href"),
    }));

    expect(links.map((link) => link.href)).toEqual([
      "/dashboard",
      "/editor",
      "/history",
      "/projects",
      "/profile",
    ]);

    // Each link has a small icon in front of its name, so we check that the name is inside
    ["Dashboard", "Code Editor", "History", "Projects", "Profile"].forEach((name, index) => {
      expect(links[index].text).toContain(name);
    });
  });

  test("logging out removes the token and returns to the login page", async () => {
    const user = userEvent.setup();
    signIn(getCurrentUser);
    renderWithProviders(routes, { route: "/dashboard" });
    await screen.findByText("Dashboard content");

    await user.click(screen.getByRole("button", { name: "Log out" }));

    await waitFor(() => expect(screen.getByText("Login page")).toBeInTheDocument());
    expect(localStorage.getItem("codesentinel_token")).toBeNull();
  });

  test("the theme button switches the theme", async () => {
    const user = userEvent.setup();
    signIn(getCurrentUser);
    renderWithProviders(routes, { route: "/dashboard" });
    await screen.findByText("Dashboard content");

    await user.click(screen.getByRole("button", { name: "Switch to light theme" }));

    expect(document.documentElement).toHaveAttribute("data-theme", "light");
  });
});