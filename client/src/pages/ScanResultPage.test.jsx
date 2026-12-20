import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { getScan, getScanFindings, getScanHistory } from "../services/scanService";
import { listProjects } from "../services/projectService";
import { makeFinding, makeScan, makeScore } from "../test/fixtures";
import { renderWithProviders, statValue } from "../test/utils";
import ScanResultPage from "./ScanResultPage";

vi.mock("../services/scanService", () => ({
  getScan: vi.fn(),
  getScanFindings: vi.fn(),
  getScanHistory: vi.fn(),
  explainFindings: vi.fn(),
  downloadReport: vi.fn(),
}));

vi.mock("../services/projectService", () => ({
  listProjects: vi.fn(),
  assignScanProject: vi.fn(),
}));

const findings = [
  makeFinding({ _id: "f1" }),
  makeFinding({
    _id: "f2",
    ruleId: "cs/hardcoded-secret",
    title: "Possible hard-coded secret",
    severity: "critical",
    kind: "potential",
    category: "security",
    line: 3,
    endLine: 3,
    evidence: 'const apiKey = "demo";',
  }),
  makeFinding({
    _id: "f3",
    ruleId: "no-unused-vars",
    title: "Unused variable",
    severity: "warning",
    kind: "confirmed",
    category: "maintainability",
    line: 8,
    endLine: 8,
    evidence: "let unused = 42;",
  }),
];

const routes = (
  <Routes>
    <Route path="/scans/:id" element={<ScanResultPage />} />
  </Routes>
);

const renderResult = () => renderWithProviders(routes, { route: "/scans/scan1" });

beforeEach(() => {
  vi.resetAllMocks();
  listProjects.mockResolvedValue({ projects: [{ _id: "p1", name: "Shop" }] });
  getScan.mockResolvedValue({ scan: makeScan() });
  getScanFindings.mockResolvedValue({ findings });
  getScanHistory.mockResolvedValue({
    scans: [
      { _id: "scan1", version: 1, parentScan: null, score: { total: 59 }, summary: { total: 3 } },
    ],
  });
});

describe("scan result page", () => {
  test("shows the file, the score and the summary numbers", async () => {
    renderResult();

    expect(await screen.findByRole("heading", { name: "sample.js", level: 1 })).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Quality score 59 out of 100" })
    ).toBeInTheDocument();
    expect(statValue(screen, "Total issues")).toBe("3");
    expect(statValue(screen, "Critical")).toBe("2");
    expect(statValue(screen, "Confirmed")).toBe("2");
    expect(statValue(screen, "Potential")).toBe("1");
  });

  test("shows the issue distribution and the recommendations with their gain", async () => {
    renderResult();

    expect(await screen.findByText("By severity")).toBeInTheDocument();
    expect(screen.getByText("By category")).toBeInTheDocument();
    expect(screen.getByText("Fix 3 confirmed critical issues")).toBeInTheDocument();
    expect(screen.getByText("+12 points")).toBeInTheDocument();
  });

  test("an older scan without a score says so", async () => {
    getScan.mockResolvedValue({ scan: makeScan({ score: undefined }) });
    renderResult();

    expect(await screen.findByText(/has no quality score yet/i)).toBeInTheDocument();
    expect(screen.queryByText("Score breakdown")).not.toBeInTheDocument();
  });

  test("lists every finding", async () => {
    renderResult();

    expect(await screen.findByRole("heading", { name: "Use of eval()" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Possible hard-coded secret" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Unused variable" })).toBeInTheDocument();
    expect(screen.getByText("Showing 3 of 3")).toBeInTheDocument();
  });

  test("the severity filter shows only that severity", async () => {
    const user = userEvent.setup();
    renderResult();
    await screen.findByRole("heading", { name: "Use of eval()" });

    await user.selectOptions(screen.getByRole("combobox", { name: /severity/i }), "warning");

    expect(screen.getByText("Showing 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Unused variable" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Use of eval()" })).not.toBeInTheDocument();
  });

  test("the type filter separates confirmed from potential findings", async () => {
    const user = userEvent.setup();
    renderResult();
    await screen.findByRole("heading", { name: "Use of eval()" });

    await user.selectOptions(screen.getByRole("combobox", { name: /type/i }), "potential");

    expect(screen.getByText("Showing 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Possible hard-coded secret" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Use of eval()" })).not.toBeInTheDocument();
  });

  test("both filters together, and a filter with no match", async () => {
    const user = userEvent.setup();
    renderResult();
    await screen.findByRole("heading", { name: "Use of eval()" });

    await user.selectOptions(screen.getByRole("combobox", { name: /severity/i }), "critical");
    await user.selectOptions(screen.getByRole("combobox", { name: /type/i }), "potential");
    expect(screen.getByText("Showing 1 of 3")).toBeInTheDocument();

    await user.selectOptions(screen.getByRole("combobox", { name: /severity/i }), "suggestion");
    expect(screen.getByText("No findings match the selected filters.")).toBeInTheDocument();
  });

  test("a scan with no findings says so, without promising perfect code", async () => {
    getScan.mockResolvedValue({
      scan: makeScan({
        summary: {
          total: 0,
          critical: 0,
          warning: 0,
          suggestion: 0,
          confirmed: 0,
          potential: 0,
          truncated: false,
        },
        score: makeScore({
          total: 100,
          rating: "Excellent",
          adjustment: 0,
          cap: { applied: false, limit: 100, reason: null },
          recommendations: [],
        }),
      }),
    });
    getScanFindings.mockResolvedValue({ findings: [] });
    renderResult();

    expect(await screen.findByText(/No issues were found by the analyzers/i)).toBeInTheDocument();
    expect(screen.getByText(/does not guarantee/i)).toBeInTheDocument();
    expect(screen.getByText(/Nothing to improve here/i)).toBeInTheDocument();
  });

  test("lists the analyzers that were used", async () => {
    renderResult();

    expect(await screen.findByText(/eslint 10\.15\.0/)).toBeInTheDocument();
    expect(screen.getByText(/pattern-checks 1\.0\.0/)).toBeInTheDocument();
    expect(screen.getByText(/duplicate-detector 1\.0\.0/)).toBeInTheDocument();
  });

  test("shows the submitted code inside a details box", async () => {
    renderResult();

    expect(await screen.findByText("Show submitted code")).toBeInTheDocument();
    expect(screen.getByText(/return eval\(a\);/)).toBeInTheDocument();
  });

  test("shows an error when the scan cannot be loaded", async () => {
    getScan.mockRejectedValue({ response: { data: { message: "Scan not found." } } });
    renderResult();

    expect(await screen.findByRole("alert")).toHaveTextContent("Scan not found.");
  });

  describe("fix verification links", () => {
    test("offers to verify a fix", async () => {
      renderResult();

      expect(await screen.findByRole("link", { name: "Verify a fix" })).toHaveAttribute(
        "href",
        "/scans/scan1/rescan"
      );
      expect(screen.queryByText("Improvement history")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Compare with previous version" })
      ).not.toBeInTheDocument();
    });

    test("a re-scan shows the version history and a link to the previous version", async () => {
      getScan.mockResolvedValue({ scan: makeScan({ version: 2, parentScan: "scan0" }) });
      getScanHistory.mockResolvedValue({
        scans: [
          { _id: "scan0", version: 1, parentScan: null, score: { total: 40 }, summary: { total: 9 } },
          { _id: "scan1", version: 2, parentScan: "scan0", score: { total: 59 }, summary: { total: 3 } },
        ],
      });
      renderResult();

      expect(await screen.findByText("Improvement history")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "v1" })).toHaveAttribute("href", "/scans/scan0");
      expect(screen.getByRole("link", { name: "v2" })).toHaveAttribute("href", "/scans/scan1");
      expect(screen.getByRole("link", { name: "Compare with previous version" })).toHaveAttribute(
        "href",
        "/compare/scan0/scan1"
      );
    });

    test("the page still works when the history cannot be loaded", async () => {
      getScanHistory.mockRejectedValue(new Error("Network Error"));
      renderResult();

      expect(await screen.findByRole("heading", { name: "sample.js", level: 1 })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Verify a fix" })).toBeInTheDocument();
    });
  });
});

describe("project of the scan", () => {
  test("shows the project the scan belongs to", async () => {
    getScan.mockResolvedValue({
      scan: makeScan({ project: { _id: "p1", name: "Shop" } }),
    });
    renderResult();

    await screen.findByRole("option", { name: "Shop" });

    await waitFor(() => expect(screen.getByLabelText("Project")).toHaveValue("p1"));
  });

  test("a scan without a project shows No project", async () => {
    getScan.mockResolvedValue({ scan: makeScan({ project: null }) });
    renderResult();

    await screen.findByRole("option", { name: "Shop" });

    expect(screen.getByLabelText("Project")).toHaveValue("");
  });
});