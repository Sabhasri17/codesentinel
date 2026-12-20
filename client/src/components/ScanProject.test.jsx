import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { assignScanProject, listProjects } from "../services/projectService";
import ScanProject from "./ScanProject";

vi.mock("../services/projectService", () => ({
  listProjects: vi.fn(),
  assignScanProject: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  listProjects.mockResolvedValue({
    projects: [
      { _id: "p1", name: "Shop" },
      { _id: "p2", name: "Blog" },
    ],
  });
});

describe("project of a scan", () => {
  test("shows the projects and the current one", async () => {
    render(<ScanProject scanId="scan1" project={{ _id: "p1", name: "Shop" }} />);

    await screen.findByRole("option", { name: "Blog" });

    expect(screen.getByRole("option", { name: "No project" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Project")).toHaveValue("p1"));
  });

  test("a scan without a project shows No project", async () => {
    render(<ScanProject scanId="scan1" project={null} />);

    await screen.findByRole("option", { name: "Shop" });

    expect(screen.getByLabelText("Project")).toHaveValue("");
  });

  test("moving the scan to another project tells how many scans moved", async () => {
    const user = userEvent.setup();
    assignScanProject.mockResolvedValue({
      success: true,
      project: { _id: "p2", name: "Blog" },
      updated: 2,
    });
    render(<ScanProject scanId="scan1" project={null} />);
    await screen.findByRole("option", { name: "Blog" });

    await user.selectOptions(screen.getByLabelText("Project"), "p2");

    expect(assignScanProject).toHaveBeenCalledWith("scan1", "p2");
    expect(await screen.findByRole("status")).toHaveTextContent(
      'Moved to the project "Blog" (2 scans in this chain).'
    );
    expect(screen.getByLabelText("Project")).toHaveValue("p2");
  });

  test("choosing No project removes the project", async () => {
    const user = userEvent.setup();
    assignScanProject.mockResolvedValue({ success: true, project: null, updated: 1 });
    render(<ScanProject scanId="scan1" project={{ _id: "p1", name: "Shop" }} />);
    await screen.findByRole("option", { name: "Blog" });
    await waitFor(() => expect(screen.getByLabelText("Project")).toHaveValue("p1"));

    await user.selectOptions(screen.getByLabelText("Project"), "");

    expect(assignScanProject).toHaveBeenCalledWith("scan1", null);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Removed from its project (1 scan in this chain)."
    );
  });

  test("a failed move shows the message and goes back to the old project", async () => {
    const user = userEvent.setup();
    assignScanProject.mockRejectedValue({
      response: { data: { message: "Project not found." } },
    });
    render(<ScanProject scanId="scan1" project={{ _id: "p1", name: "Shop" }} />);
    await screen.findByRole("option", { name: "Blog" });
    await waitFor(() => expect(screen.getByLabelText("Project")).toHaveValue("p1"));

    await user.selectOptions(screen.getByLabelText("Project"), "p2");

    expect(await screen.findByRole("alert")).toHaveTextContent("Project not found.");
    expect(screen.getByLabelText("Project")).toHaveValue("p1");
  });

  test("the drop-down still works when the projects cannot be loaded", async () => {
    listProjects.mockRejectedValue(new Error("Network Error"));
    render(<ScanProject scanId="scan1" project={null} />);

    expect(screen.getByRole("option", { name: "No project" })).toBeInTheDocument();
    expect(screen.getByLabelText("Project")).toBeEnabled();
  });
});