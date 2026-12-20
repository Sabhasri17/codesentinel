import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  createProject,
  deleteProject,
  listProjects,
  updateProject,
} from "../services/projectService";
import { renderWithProviders } from "../test/utils";
import ProjectsPage from "./ProjectsPage";

vi.mock("../services/projectService", () => ({
  listProjects: vi.fn(),
  createProject: vi.fn(),
  updateProject: vi.fn(),
  deleteProject: vi.fn(),
}));

const project = (overrides = {}) => ({
  _id: "p1",
  name: "Shop",
  description: "The online shop",
  stats: {
    scanCount: 3,
    lastScanAt: "2026-11-28T09:30:00.000Z",
    latestScore: 72,
    averageScore: 65.5,
  },
  ...overrides,
});

const list = (items) => ({ success: true, count: items.length, projects: items });

const renderPage = () => renderWithProviders(<ProjectsPage />, { route: "/projects" });

const cardOf = (name) => screen.getByRole("heading", { name }).closest("li");

beforeEach(() => {
  vi.resetAllMocks();
  listProjects.mockResolvedValue(list([project()]));
});

describe("projects page: list", () => {
  test("shows each project with its numbers", async () => {
    renderPage();

    const card = within(await screen.findByRole("heading", { name: "Shop" }).then((h) => h.closest("li")));

    expect(card.getByText("The online shop")).toBeInTheDocument();
    expect(card.getByText("3")).toBeInTheDocument();
    expect(card.getByText("72")).toBeInTheDocument();
    expect(card.getByText("65.5")).toBeInTheDocument();
  });

  test("a project without scans shows dashes", async () => {
    listProjects.mockResolvedValue(
      list([
        project({
          stats: { scanCount: 0, lastScanAt: null, latestScore: null, averageScore: null },
        }),
      ])
    );
    renderPage();

    const card = within((await screen.findByRole("heading", { name: "Shop" })).closest("li"));

    expect(card.getByText("0")).toBeInTheDocument();
    expect(card.getAllByText("—")).toHaveLength(3);
  });

  test("links to the scans of the project", async () => {
    renderPage();

    expect(await screen.findByRole("link", { name: "View scans" })).toHaveAttribute(
      "href",
      "/history?project=p1"
    );
  });

  test("says so when there are no projects", async () => {
    listProjects.mockResolvedValue(list([]));
    renderPage();

    expect(await screen.findByText("No projects yet")).toBeInTheDocument();
  });

  test("shows an error when the projects cannot be loaded", async () => {
    listProjects.mockRejectedValue({ response: { data: { message: "Not authorized. Please log in." } } });
    renderPage();

    expect(await screen.findByRole("alert")).toHaveTextContent("Not authorized. Please log in.");
  });
});

describe("projects page: create", () => {
  test("creates a project, clears the form and loads the list again", async () => {
    const user = userEvent.setup();
    createProject.mockResolvedValue({ project: project({ _id: "p2", name: "Blog" }) });
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.type(screen.getByLabelText("Project name"), "  Blog  ");
    await user.type(screen.getByLabelText("Description (optional)"), "My blog");
    await user.click(screen.getByRole("button", { name: "Create project" }));

    expect(createProject).toHaveBeenCalledWith({ name: "Blog", description: "My blog" });
    await waitFor(() => expect(listProjects).toHaveBeenCalledTimes(2));
    expect(screen.getByLabelText("Project name")).toHaveValue("");
  });

  test("a name that is too short is refused without calling the server", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.type(screen.getByLabelText("Project name"), "A");
    await user.click(screen.getByRole("button", { name: "Create project" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Project name must be between 2 and 60 characters."
    );
    expect(createProject).not.toHaveBeenCalled();
  });

  test("shows the message of the server, for example for a name that exists", async () => {
    const user = userEvent.setup();
    createProject.mockRejectedValue({
      response: { data: { message: "You already have a project with this name." } },
    });
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.type(screen.getByLabelText("Project name"), "Shop");
    await user.click(screen.getByRole("button", { name: "Create project" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/already have a project/i);
    expect(screen.getByLabelText("Project name")).toHaveValue("Shop");
  });
});

describe("projects page: edit", () => {
  test("changes the name and description", async () => {
    const user = userEvent.setup();
    updateProject.mockResolvedValue({ project: project() });
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.click(screen.getByRole("button", { name: "Edit" }));

    expect(screen.getByLabelText("New name")).toHaveValue("Shop");
    expect(screen.getByLabelText("New description")).toHaveValue("The online shop");

    await user.clear(screen.getByLabelText("New name"));
    await user.type(screen.getByLabelText("New name"), "Shop 2");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(updateProject).toHaveBeenCalledWith("p1", {
      name: "Shop 2",
      description: "The online shop",
    });
    await waitFor(() => expect(listProjects).toHaveBeenCalledTimes(2));
  });

  test("Cancel leaves the project as it was", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.type(screen.getByLabelText("New name"), "xyz");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("heading", { name: "Shop" })).toBeInTheDocument();
    expect(updateProject).not.toHaveBeenCalled();
  });

  test("a name that is too short is refused", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.clear(screen.getByLabelText("New name"));
    await user.type(screen.getByLabelText("New name"), "A");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Project name must be between 2 and 60 characters."
    );
    expect(updateProject).not.toHaveBeenCalled();
  });

  test("shows the message of the server when saving fails", async () => {
    const user = userEvent.setup();
    updateProject.mockRejectedValue({
      response: { data: { message: "You already have a project with this name." } },
    });
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.type(screen.getByLabelText("New name"), "2");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/already have a project/i);
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });
});

describe("projects page: delete", () => {
  test("asks first, and by default the scans are kept", async () => {
    const user = userEvent.setup();
    deleteProject.mockResolvedValue({ success: true });
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(screen.getByText(/Delete the project "Shop"\?/)).toBeInTheDocument();
    expect(screen.getByText(/scans are kept/i)).toBeInTheDocument();
    expect(deleteProject).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Delete project" }));

    expect(deleteProject).toHaveBeenCalledWith("p1", false);
    await waitFor(() => expect(listProjects).toHaveBeenCalledTimes(2));
  });

  test("the scans are deleted only when the box is ticked", async () => {
    const user = userEvent.setup();
    deleteProject.mockResolvedValue({ success: true });
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("checkbox", { name: "Also delete its 3 scans" }));
    await user.click(screen.getByRole("button", { name: "Delete project" }));

    expect(deleteProject).toHaveBeenCalledWith("p1", true);
  });

  test("uses the singular for one scan", async () => {
    const user = userEvent.setup();
    listProjects.mockResolvedValue(
      list([project({ stats: { scanCount: 1, lastScanAt: null, latestScore: 50, averageScore: 50 } })])
    );
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(screen.getByRole("checkbox", { name: "Also delete its 1 scan" })).toBeInTheDocument();
  });

  test("a project without scans has no option to delete scans", async () => {
    const user = userEvent.setup();
    listProjects.mockResolvedValue(
      list([
        project({
          stats: { scanCount: 0, lastScanAt: null, latestScore: null, averageScore: null },
        }),
      ])
    );
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  test("Cancel closes the question and deletes nothing", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByText(/Delete the project/)).not.toBeInTheDocument();
    expect(deleteProject).not.toHaveBeenCalled();
    expect(within(cardOf("Shop")).getByRole("button", { name: "Delete" })).toBeInTheDocument();
  });

  test("shows the message of the server when deleting fails", async () => {
    const user = userEvent.setup();
    deleteProject.mockRejectedValue({ response: { data: { message: "Project not found." } } });
    renderPage();
    await screen.findByRole("heading", { name: "Shop" });

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete project" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Project not found.");
  });
});