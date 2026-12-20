import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { getCurrentUser } from "../services/authService";
import { getDashboardSummary } from "../services/dashboardService";
import { makeScan, makeUser } from "../test/fixtures";
import { renderWithProviders, signIn, statValue } from "../test/utils";
import DashboardPage from "./DashboardPage";

vi.mock("../services/authService", () => ({
  registerUser: vi.fn(),
  loginUser: vi.fn(),
  getCurrentUser: vi.fn(),
}));

vi.mock("../services/dashboardService", () => ({
  getDashboardSummary: vi.fn(),
}));

// The charts need a real browser size, so they are replaced by plain boxes here
vi.mock("recharts", async () => {
  const React = await import("react");
  // Only the outer box has the test id, so the test finds exactly one chart
  const Chart = ({ children }) =>
    React.createElement("div", { "data-testid": "chart" }, children);
  const Plain = ({ children }) => React.createElement("div", null, children);
  const Nothing = () => null;

  return {
    ResponsiveContainer: Chart,
    LineChart: Plain,
    Line: Nothing,
    XAxis: Nothing,
    YAxis: Nothing,
    CartesianGrid: Nothing,
    Tooltip: Nothing,
  };
});

const emptySummary = {
  success: true,
  totals: {
    totalScans: 0,
    totalIssues: 0,
    critical: 0,
    warning: 0,
    suggestion: 0,
    scoredScans: 0,
  },
  averageScore: null,
  recentScans: [],
  chart: [],
};

const filledSummary = {
  success: true,
  totals: {
    totalScans: 15,
    totalIssues: 120,
    critical: 30,
    warning: 60,
    suggestion: 30,
    scoredScans: 15,
  },
  averageScore: 68.4,
  recentScans: [
    makeScan({ _id: "a1", fileName: "alpha.js", score: { total: 72 } }),
    makeScan({ _id: "b2", fileName: "beta.js", score: undefined }),
  ],
  chart: [
    { id: "a1", fileName: "alpha.js", createdAt: "2026-11-27T10:00:00.000Z", score: 60, total: 5 },
    { id: "b2", fileName: "beta.js", createdAt: "2026-11-28T10:00:00.000Z", score: 72, total: 3 },
  ],
};

beforeEach(() => {
  vi.resetAllMocks();
  signIn(getCurrentUser, makeUser({ name: "Sabhasri C S" }));
});

describe("dashboard", () => {
  test("greets the user by first name", async () => {
    getDashboardSummary.mockResolvedValue(emptySummary);
    renderWithProviders(<DashboardPage />);

    expect(
      await screen.findByRole("heading", { name: "Welcome, Sabhasri" })
    ).toBeInTheDocument();
  });

  test("a new user sees zeros, no average score and an invitation to scan", async () => {
    getDashboardSummary.mockResolvedValue(emptySummary);
    renderWithProviders(<DashboardPage />);

    expect(await screen.findByText("No scans yet")).toBeInTheDocument();
    expect(statValue(screen, "Total scans")).toBe("0");
    expect(statValue(screen, "Average quality score")).toBe("—");
    expect(screen.getByText("No scored scans yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open code editor" })).toHaveAttribute(
      "href",
      "/editor"
    );
    expect(screen.queryByTestId("chart")).not.toBeInTheDocument();
  });

  test("shows the real numbers sent by the server", async () => {
    getDashboardSummary.mockResolvedValue(filledSummary);
    renderWithProviders(<DashboardPage />);

    await screen.findByText("Recent scans");

    expect(statValue(screen, "Total scans")).toBe("15");
    expect(statValue(screen, "Total issues")).toBe("120");
    expect(statValue(screen, "Critical issues")).toBe("30");
    expect(statValue(screen, "Warnings")).toBe("60");
    expect(statValue(screen, "Suggestions")).toBe("30");
    expect(statValue(screen, "Average quality score")).toBe("68.4");
    expect(screen.getByText("Out of 100, from 15 scored scans")).toBeInTheDocument();
    expect(screen.getByTestId("chart")).toBeInTheDocument();
  });

  test("says 'scan' (not 'scans') for a single scored scan", async () => {
    getDashboardSummary.mockResolvedValue({
      ...filledSummary,
      totals: { ...filledSummary.totals, scoredScans: 1 },
    });
    renderWithProviders(<DashboardPage />);

    expect(await screen.findByText("Out of 100, from 1 scored scan")).toBeInTheDocument();
  });

  test("lists the recent scans with a score or a dash, and a link to each report", async () => {
    getDashboardSummary.mockResolvedValue(filledSummary);
    renderWithProviders(<DashboardPage />);

    const alphaRow = (await screen.findByText("alpha.js")).closest("tr");
    const betaRow = screen.getByText("beta.js").closest("tr");

    expect(alphaRow).toHaveTextContent("72 / 100");
    expect(betaRow).toHaveTextContent("—");

    const links = screen.getAllByRole("link", { name: "View report" });
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/scans/a1", "/scans/b2"]);
  });

  test("shows an error when the numbers cannot be loaded", async () => {
    getDashboardSummary.mockRejectedValue({
      response: { data: { message: "Not authorized. Please log in." } },
    });
    renderWithProviders(<DashboardPage />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Not authorized. Please log in.");
  });
});