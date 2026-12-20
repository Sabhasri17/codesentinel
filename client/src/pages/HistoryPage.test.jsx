import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { listScans } from "../services/scanService";
import { listProjects } from "../services/projectService";
import { makeScan } from "../test/fixtures";
import { renderWithProviders } from "../test/utils";
import HistoryPage from "./HistoryPage";

vi.mock("../services/scanService", () => ({
  listScans: vi.fn(),
}));

vi.mock("../services/projectService", () => ({
  listProjects: vi.fn(),
}));

function ComparePlaceholder() {
  const { fromId, toId } = useParams();
  return (
    <p>
      compare {fromId} to {toId}
    </p>
  );
}

const routes = (
  <Routes>
    <Route path="/history" element={<HistoryPage />} />
    <Route path="/compare/:fromId/:toId" element={<ComparePlaceholder />} />
  </Routes>
);

const scans = [
  makeScan({
    _id: "s1",
    fileName: "alpha.js",
    createdAt: "2026-11-01T10:00:00.000Z",
    version: 1,
    score: { total: 80 },
  }),
  makeScan({
    _id: "s2",
    fileName: "beta.js",
    createdAt: "2026-11-05T10:00:00.000Z",
    version: 2,
    score: undefined,
  }),
];

const page = (items = scans, pagination = {}) => ({
  success: true,
  scans: items,
  pagination: { page: 1, limit: 10, total: items.length, pages: 1, ...pagination },
});

const renderHistory = () => renderWithProviders(routes, { route: "/history" });

beforeEach(() => {
  vi.resetAllMocks();
  listScans.mockResolvedValue(page());
  listProjects.mockResolvedValue({
    projects: [
      { _id: "p1", name: "Shop" },
      { _id: "p2", name: "Blog" },
    ],
  });
});

describe("scan history page", () => {
  test("loads the first page, newest first", async () => {
    renderHistory();

    expect(await screen.findByText("alpha.js")).toBeInTheDocument();
    expect(listScans).toHaveBeenCalledWith({ page: 1, limit: 10, sort: "newest" });
  });

  test("shows version, score or a dash, issue counts and links", async () => {
    renderHistory();

    const alphaRow = (await screen.findByText("alpha.js")).closest("tr");
    const betaRow = screen.getByText("beta.js").closest("tr");

    expect(alphaRow).toHaveTextContent("v1");
    expect(alphaRow).toHaveTextContent("80 / 100");
    expect(betaRow).toHaveTextContent("v2");
    expect(betaRow).toHaveTextContent("—");

    const links = screen.getAllByRole("link", { name: /View report|Verify fix/ });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/scans/s1",
      "/scans/s1/rescan",
      "/scans/s2",
      "/scans/s2/rescan",
    ]);
  });

  test("searches by file name", async () => {
    const user = userEvent.setup();
    renderHistory();
    await screen.findByText("alpha.js");

    await user.type(screen.getByLabelText("File name"), "beta");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(listScans).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        sort: "newest",
        search: "beta",
      })
    );
  });

  test("sorts by the lowest score", async () => {
    const user = userEvent.setup();
    renderHistory();
    await screen.findByText("alpha.js");

    await user.selectOptions(screen.getByLabelText("Sort by"), "score-low");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(listScans).toHaveBeenLastCalledWith({ page: 1, limit: 10, sort: "score-low" })
    );
  });

  test("filters scans with critical issues", async () => {
    const user = userEvent.setup();
    renderHistory();
    await screen.findByText("alpha.js");

    await user.click(screen.getByRole("checkbox", { name: "Only scans with critical issues" }));
    await user.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(listScans).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        sort: "newest",
        critical: true,
      })
    );
  });

  test("Reset clears the filters", async () => {
    const user = userEvent.setup();
    renderHistory();
    await screen.findByText("alpha.js");

    await user.type(screen.getByLabelText("File name"), "beta");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    await user.click(screen.getByRole("button", { name: "Reset" }));

    expect(screen.getByLabelText("File name")).toHaveValue("");
    await waitFor(() =>
      expect(listScans).toHaveBeenLastCalledWith({ page: 1, limit: 10, sort: "newest" })
    );
  });

  test("moves between pages", async () => {
    const user = userEvent.setup();
    listScans.mockResolvedValue(page(scans, { total: 25, pages: 3 }));
    renderHistory();

    expect(await screen.findByText("Page 1 of 3 (25 scans)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() =>
      expect(listScans).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    );
  });

  test("there is no paging when everything fits on one page", async () => {
    renderHistory();
    await screen.findByText("alpha.js");

    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();
  });

  describe("comparing two scans", () => {
    test("the button needs exactly two selected scans", async () => {
      const user = userEvent.setup();
      renderHistory();
      await screen.findByText("alpha.js");

      const compare = screen.getByRole("button", { name: "Compare selected" });
      expect(compare).toBeDisabled();

      await user.click(screen.getByRole("checkbox", { name: /Select alpha\.js/ }));
      expect(compare).toBeDisabled();
      expect(screen.getByText("Select one more scan.")).toBeInTheDocument();

      await user.click(screen.getByRole("checkbox", { name: /Select beta\.js/ }));
      expect(compare).toBeEnabled();
      expect(screen.getByText("Two scans selected.")).toBeInTheDocument();
    });

    test("opens the comparison with the older scan first, whatever the click order", async () => {
      const user = userEvent.setup();
      renderHistory();
      await screen.findByText("alpha.js");

      // The newer scan is selected first
      await user.click(screen.getByRole("checkbox", { name: /Select beta\.js/ }));
      await user.click(screen.getByRole("checkbox", { name: /Select alpha\.js/ }));
      await user.click(screen.getByRole("button", { name: "Compare selected" }));

      expect(await screen.findByText("compare s1 to s2")).toBeInTheDocument();
    });

    test("selecting a third scan replaces the oldest choice", async () => {
      const user = userEvent.setup();
      listScans.mockResolvedValue(
        page([
          ...scans,
          makeScan({ _id: "s3", fileName: "gamma.js", createdAt: "2026-11-09T10:00:00.000Z" }),
        ])
      );
      renderHistory();
      await screen.findByText("alpha.js");

      await user.click(screen.getByRole("checkbox", { name: /Select alpha\.js/ }));
      await user.click(screen.getByRole("checkbox", { name: /Select beta\.js/ }));
      await user.click(screen.getByRole("checkbox", { name: /Select gamma\.js/ }));

      expect(screen.getByRole("checkbox", { name: /Select alpha\.js/ })).not.toBeChecked();
      expect(screen.getByRole("checkbox", { name: /Select beta\.js/ })).toBeChecked();
      expect(screen.getByRole("checkbox", { name: /Select gamma\.js/ })).toBeChecked();
    });
  });

  describe("empty and error states", () => {
    test("no scans at all", async () => {
      listScans.mockResolvedValue(page([]));
      renderHistory();

      expect(await screen.findByText("No scans yet")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Open code editor" })).toBeInTheDocument();
    });

    test("no scan matches the filters", async () => {
      const user = userEvent.setup();
      renderHistory();
      await screen.findByText("alpha.js");

      listScans.mockResolvedValue(page([]));
      await user.type(screen.getByLabelText("File name"), "zzz");
      await user.click(screen.getByRole("button", { name: "Apply" }));

      expect(await screen.findByText("No scans match your filters")).toBeInTheDocument();
    });

    test("the list cannot be loaded", async () => {
      listScans.mockRejectedValue({ response: { data: { message: "Not authorized. Please log in." } } });
      renderHistory();

      expect(await screen.findByRole("alert")).toHaveTextContent("Not authorized. Please log in.");
    });
  });
});

describe("project filter", () => {
  test("the table shows the project of each scan, or a dash", async () => {
    listScans.mockResolvedValue(
      page([
        makeScan({ _id: "s1", fileName: "alpha.js", project: { _id: "p1", name: "Shop" } }),
        makeScan({ _id: "s2", fileName: "beta.js", project: null }),
      ])
    );
    renderHistory();

    const alphaRow = (await screen.findByText("alpha.js")).closest("tr");
    const betaRow = screen.getByText("beta.js").closest("tr");

    expect(alphaRow).toHaveTextContent("Shop");
    expect(betaRow).not.toHaveTextContent("Shop");
  });

  test("filters by a project", async () => {
    const user = userEvent.setup();
    renderHistory();
    await screen.findByText("alpha.js");
    await screen.findByRole("option", { name: "Shop" });

    await user.selectOptions(screen.getByLabelText("Project"), "p1");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(listScans).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        sort: "newest",
        project: "p1",
      })
    );
  });

  test("filters scans that are in no project", async () => {
    const user = userEvent.setup();
    renderHistory();
    await screen.findByText("alpha.js");

    await user.selectOptions(screen.getByLabelText("Project"), "none");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(listScans).toHaveBeenLastCalledWith({
        page: 1,
        limit: 10,
        sort: "newest",
        project: "none",
      })
    );
  });

  test("opens with the project from the address (the View scans link)", async () => {
    renderWithProviders(routes, { route: "/history?project=p2" });

    await screen.findByText("alpha.js");

    expect(listScans).toHaveBeenCalledWith({
      page: 1,
      limit: 10,
      sort: "newest",
      project: "p2",
    });
    await waitFor(() => expect(screen.getByLabelText("Project")).toHaveValue("p2"));
  });

  test("Reset removes the project filter", async () => {
    const user = userEvent.setup();
    renderHistory();
    await screen.findByText("alpha.js");
    await screen.findByRole("option", { name: "Shop" });

    await user.selectOptions(screen.getByLabelText("Project"), "p1");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    await user.click(screen.getByRole("button", { name: "Reset" }));

    await waitFor(() =>
      expect(listScans).toHaveBeenLastCalledWith({ page: 1, limit: 10, sort: "newest" })
    );
    expect(screen.getByLabelText("Project")).toHaveValue("");
  });

  test("a project with no matching scan says so", async () => {
    const user = userEvent.setup();
    renderHistory();
    await screen.findByText("alpha.js");
    await screen.findByRole("option", { name: "Blog" });

    listScans.mockResolvedValue(page([]));
    await user.selectOptions(screen.getByLabelText("Project"), "p2");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    expect(await screen.findByText("No scans match your filters")).toBeInTheDocument();
  });

  test("the page still works when the projects cannot be loaded", async () => {
    listProjects.mockRejectedValue(new Error("Network Error"));
    renderHistory();

    expect(await screen.findByText("alpha.js")).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Unassigned" })).toBeInTheDocument();
  });
});