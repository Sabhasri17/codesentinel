import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createScan } from "../services/scanService";
import { listProjects } from "../services/projectService";
import { renderWithProviders } from "../test/utils";
import { SAMPLE_CODE } from "../utils/languages";
import EditorPage from "./EditorPage";

vi.mock("../services/scanService", () => ({
  createScan: vi.fn(),
}));

vi.mock("../services/projectService", () => ({
  listProjects: vi.fn(),
}));

// The real code editor needs a browser, so it is replaced by a text box
vi.mock("@monaco-editor/react", async () => {
  const React = await import("react");

  return {
    default: ({ value, onChange }) =>
      React.createElement("textarea", {
        "data-testid": "code-editor",
        value,
        onChange: (event) => onChange(event.target.value),
      }),
  };
});

function ScanPlaceholder() {
  const { id } = useParams();
  return <p>Scan page {id}</p>;
}

const editorRoutes = (
  <Routes>
    <Route path="/editor" element={<EditorPage />} />
    <Route path="/scans/:id" element={<ScanPlaceholder />} />
  </Routes>
);

const renderEditor = () => renderWithProviders(editorRoutes, { route: "/editor" });

beforeEach(() => {
  vi.resetAllMocks();
  listProjects.mockReturnValue(new Promise(() => {}));
});

describe("code editor", () => {
  test("starts with the sample code and a file name", () => {
    renderEditor();

    expect(screen.getByTestId("code-editor")).toHaveValue(SAMPLE_CODE);
    expect(screen.getByLabelText("File name")).toHaveValue("sample.js");
    expect(screen.getByRole("button", { name: "Analyze Code" })).toBeEnabled();
  });

  test("only JavaScript can be chosen for now", () => {
    renderEditor();

    expect(screen.getByRole("option", { name: "JavaScript" })).toBeEnabled();
    expect(screen.getByRole("option", { name: /Python/ })).toBeDisabled();
    expect(screen.getByRole("option", { name: /TypeScript/ })).toBeDisabled();
  });

  test("Clear empties the editor and disables Analyze", async () => {
    const user = userEvent.setup();
    renderEditor();

    await user.click(screen.getByRole("button", { name: "Clear" }));

    expect(screen.getByTestId("code-editor")).toHaveValue("");
    expect(screen.getByLabelText("File name")).toHaveValue("untitled.js");
    expect(screen.getByRole("button", { name: "Analyze Code" })).toBeDisabled();
  });

  test("Reset brings the sample code back", async () => {
    const user = userEvent.setup();
    renderEditor();

    await user.click(screen.getByRole("button", { name: "Clear" }));
    await user.click(screen.getByRole("button", { name: "Reset" }));

    expect(screen.getByTestId("code-editor")).toHaveValue(SAMPLE_CODE);
    expect(screen.getByLabelText("File name")).toHaveValue("sample.js");
  });

  test("shows the number of lines and characters", () => {
    renderEditor();

    fireEvent.change(screen.getByTestId("code-editor"), {
      target: { value: "one\ntwo\nthree" },
    });

    expect(screen.getByText("3 lines")).toBeInTheDocument();
    expect(screen.getByText("13 characters")).toBeInTheDocument();
  });

  describe("analyzing", () => {
    test("sends the code, the language and the file name, then opens the report", async () => {
      const user = userEvent.setup();
      createScan.mockResolvedValue({ scan: { _id: "newscan" } });
      renderEditor();

      fireEvent.change(screen.getByTestId("code-editor"), {
        target: { value: "export const a = 1;\n" },
      });
      fireEvent.change(screen.getByLabelText("File name"), {
        target: { value: "mine.js" },
      });
      await user.click(screen.getByRole("button", { name: "Analyze Code" }));

      expect(await screen.findByText("Scan page newscan")).toBeInTheDocument();
      expect(createScan).toHaveBeenCalledWith({
        code: "export const a = 1;\n",
        language: "javascript",
        fileName: "mine.js",
      });
    });

    test("shows a waiting state while the code is analyzed", async () => {
      const user = userEvent.setup();
      createScan.mockReturnValue(new Promise(() => {}));
      renderEditor();

      await user.click(screen.getByRole("button", { name: "Analyze Code" }));

      expect(screen.getByRole("button", { name: "Analyzing..." })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Clear" })).toBeDisabled();
    });

    test("a failed analysis shows the message and the user keeps the code", async () => {
      const user = userEvent.setup();
      createScan.mockRejectedValue({
        response: {
          data: { message: "Too many scan requests. Please wait a minute and try again." },
        },
      });
      renderEditor();

      await user.click(screen.getByRole("button", { name: "Analyze Code" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(/too many scan requests/i);
      expect(screen.getByRole("button", { name: "Analyze Code" })).toBeEnabled();
      expect(screen.getByTestId("code-editor")).toHaveValue(SAMPLE_CODE);
    });
  });

  describe("uploading a file", () => {
    const upload = (file) => {
      const input = document.querySelector('input[type="file"]');
      fireEvent.change(input, { target: { files: [file] } });
    };

    test("a JavaScript file is loaded into the editor", async () => {
      renderEditor();

      upload(new File(["const a = 1;"], "mine.js", { type: "text/javascript" }));

      expect(await screen.findByText("Loaded mine.js")).toBeInTheDocument();
      expect(screen.getByTestId("code-editor")).toHaveValue("const a = 1;");
      expect(screen.getByLabelText("File name")).toHaveValue("mine.js");
    });

    test("another file type is refused", async () => {
      renderEditor();

      upload(new File(["hello"], "notes.txt", { type: "text/plain" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Unsupported file type. Allowed: .js, .jsx, .mjs, .cjs"
      );
      expect(screen.getByTestId("code-editor")).toHaveValue(SAMPLE_CODE);
    });

    test("a file above 200 KB is refused", async () => {
      renderEditor();

      upload(new File(["x".repeat(200 * 1024 + 1)], "big.js", { type: "text/javascript" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "File is too large. The limit is 200 KB."
      );
    });

    test("a file that is not text is refused", async () => {
      renderEditor();

      upload(new File(["abc\u0000def"], "binary.js", { type: "text/javascript" }));

      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent("This does not look like a text file.")
      );
      expect(screen.getByTestId("code-editor")).toHaveValue(SAMPLE_CODE);
    });
  });
});
describe("choosing a project", () => {
  test("the chosen project is sent with the code", async () => {
    const user = userEvent.setup();
    listProjects.mockResolvedValue({ projects: [{ _id: "p1", name: "Shop" }] });
    createScan.mockResolvedValue({ scan: { _id: "newscan" } });
    renderEditor();

    await screen.findByRole("option", { name: "Shop" });
    await user.selectOptions(screen.getByLabelText("Project"), "p1");
    await user.click(screen.getByRole("button", { name: "Analyze Code" }));

    expect(await screen.findByText("Scan page newscan")).toBeInTheDocument();
    expect(createScan).toHaveBeenCalledWith({
      code: SAMPLE_CODE,
      language: "javascript",
      fileName: "sample.js",
      project: "p1",
    });
  });

  test("without a project the request has no project field", async () => {
    const user = userEvent.setup();
    createScan.mockResolvedValue({ scan: { _id: "newscan" } });
    renderEditor();

    await user.click(screen.getByRole("button", { name: "Analyze Code" }));
    await screen.findByText("Scan page newscan");

    expect(createScan.mock.calls[0][0]).not.toHaveProperty("project");
  });

  test("the editor still works when the projects cannot be loaded", async () => {
    listProjects.mockRejectedValue(new Error("Network Error"));
    renderEditor();

    expect(screen.getByRole("button", { name: "Analyze Code" })).toBeEnabled();
    expect(screen.getByRole("option", { name: "No project" })).toBeInTheDocument();
  });
});