import { screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { compareScans } from "../services/scanService";
import { makeComparison } from "../test/fixtures";
import { renderWithProviders, statValue } from "../test/utils";
import ComparePage from "./ComparePage";

vi.mock("../services/scanService", () => ({
  compareScans: vi.fn(),
}));

const routes = (
  <Routes>
    <Route path="/compare/:fromId/:toId" element={<ComparePage />} />
  </Routes>
);

const renderCompare = (comparison = makeComparison()) => {
  compareScans.mockResolvedValue({ comparison });
  return renderWithProviders(routes, { route: "/compare/scan1/scan2" });
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("fix verification page", () => {
  test("asks the server to compare the two scans in the URL", async () => {
    renderCompare();

    await screen.findByRole("heading", { name: "Fix verification" });

    expect(compareScans).toHaveBeenCalledWith("scan1", "scan2");
  });

  test("shows the score before, after and the change", async () => {
    renderCompare();
    await screen.findByRole("heading", { name: "Fix verification" });

    expect(statValue(screen, "Score before")).toContain("45");
    expect(statValue(screen, "Score after")).toContain("60");
    expect(statValue(screen, "Score change")).toBe("+15");
  });

  test("shows a negative change without a plus sign and a dash when there is no score", async () => {
    renderCompare(makeComparison({ scoreChange: -10 }));
    await screen.findByRole("heading", { name: "Fix verification" });
    expect(statValue(screen, "Score change")).toBe("-10");
  });

  test("a missing score change is shown as a dash", async () => {
    renderCompare(
      makeComparison({
        scoreChange: null,
        from: { ...makeComparison().from, score: null, rating: null },
      })
    );
    await screen.findByRole("heading", { name: "Fix verification" });

    expect(statValue(screen, "Score change")).toBe("—");
    expect(statValue(screen, "Score before")).toContain("—");
  });

  test("counts resolved, remaining and new issues", async () => {
    renderCompare();
    await screen.findByRole("heading", { name: "Fix verification" });

    expect(statValue(screen, "Resolved")).toContain("2");
    expect(statValue(screen, "Remaining")).toContain("1");
    expect(statValue(screen, "New")).toContain("0");
  });

  test("lists the issues in the three sections", async () => {
    renderCompare();

    expect(await screen.findByRole("heading", { name: /Resolved issues/ })).toHaveTextContent("(2)");
    expect(screen.getByRole("heading", { name: /Remaining issues/ })).toHaveTextContent("(1)");
    expect(screen.getByRole("heading", { name: /New issues/ })).toHaveTextContent("(0)");

    expect(screen.getByText("Use of eval()")).toBeInTheDocument();
    expect(screen.getByText("Unused variable")).toBeInTheDocument();
    expect(screen.getByText("Loose equality comparison")).toBeInTheDocument();
    expect(screen.getByText("No new issues were introduced.")).toBeInTheDocument();
  });

  test("a remaining issue that moved shows its old line", async () => {
    renderCompare();

    expect(await screen.findByText(/was line 5/)).toBeInTheDocument();
  });

  test.each([
    ["improved", { introduced: [] }, /Good progress: 2 issue\(s\) resolved and no new issues/],
    [
      "worse",
      {
        resolved: [],
        introduced: makeComparison().resolved,
        counts: { previousTotal: 1, currentTotal: 3, resolved: 0, remaining: 1, introduced: 2 },
      },
      /2 new issue\(s\) were introduced and none were resolved/,
    ],
    [
      "mixed",
      {
        introduced: makeComparison().resolved.slice(0, 1),
        counts: { previousTotal: 3, currentTotal: 2, resolved: 2, remaining: 1, introduced: 1 },
      },
      /2 issue\(s\) resolved, but 1 new issue\(s\) were introduced/,
    ],
    [
      "unchanged",
      {
        resolved: [],
        introduced: [],
        counts: { previousTotal: 1, currentTotal: 1, resolved: 0, remaining: 1, introduced: 0 },
      },
      /No issues were resolved or introduced/,
    ],
    ])("verdict %s", async (verdict, changes, message) => {
    renderCompare(makeComparison({ verdict, ...changes }));

    // Wait until the comparison has loaded (the loading spinner is also a "status")
    await screen.findByRole("heading", { name: "Fix verification" });

    expect(screen.getByRole("status")).toHaveTextContent(message);
  });

  test("links to both reports and to another verification", async () => {
    renderCompare();
    await screen.findByRole("heading", { name: "Fix verification" });

    expect(screen.getByRole("link", { name: "View the new report" })).toHaveAttribute(
      "href",
      "/scans/scan2"
    );
    expect(screen.getByRole("link", { name: "View the earlier report" })).toHaveAttribute(
      "href",
      "/scans/scan1"
    );
    expect(screen.getByRole("link", { name: "Verify another fix" })).toHaveAttribute(
      "href",
      "/scans/scan2/rescan"
    );
  });

  test("explains how issues are matched, including the limit of the method", async () => {
    renderCompare();

    expect(await screen.findByText(/not by line number/i)).toBeInTheDocument();
  });

  test("shows an error when the scans cannot be compared", async () => {
    compareScans.mockRejectedValue({ response: { data: { message: "Scan not found." } } });
    renderWithProviders(routes, { route: "/compare/scan1/scan2" });

    expect(await screen.findByRole("alert")).toHaveTextContent("Scan not found.");
    expect(screen.getByRole("link", { name: "← Back to history" })).toBeInTheDocument();
  });
});