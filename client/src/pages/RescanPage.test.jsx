import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useParams } from "react-router-dom";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { getScan, rescanScan } from "../services/scanService";
import { makeScan } from "../test/fixtures";
import { renderWithProviders } from "../test/utils";
import RescanPage from "./RescanPage";

vi.mock("../services/scanService", () => ({
  getScan: vi.fn(),
  rescanScan: vi.fn(),
}));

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
    <Route path="/scans/:id/rescan" element={<RescanPage />} />
    <Route path="/compare/:fromId/:toId" element={<ComparePlaceholder />} />
  </Routes>
);

const ORIGINAL = "const a = 1;\nreturn eval(a);\n";
const FIXED = "const a = 1;\nreturn a;\n";

const renderRescan = () => renderWithProviders(routes, { route: "/scans/scan1/rescan" });

beforeEach(() => {
  vi.resetAllMocks();
  getScan.mockResolvedValue({ scan: makeScan({ code: ORIGINAL }) });
});

describe("verify a fix page", () => {
  test("opens the editor with the code of the earlier scan", async () => {
    renderRescan();

    expect(await screen.findByTestId("code-editor")).toHaveValue(ORIGINAL);
    expect(screen.getByRole("heading", { name: "Verify a fix" })).toBeInTheDocument();
    expect(screen.getByText(/score 59, 3 issues/)).toBeInTheDocument();
  });

  test("verification needs a change in the code first", async () => {
    renderRescan();
    await screen.findByTestId("code-editor");

    expect(screen.getByRole("button", { name: "Verify fix" })).toBeDisabled();
    expect(screen.getByText("Change the code to enable verification.")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("code-editor"), { target: { value: FIXED } });

    expect(screen.getByRole("button", { name: "Verify fix" })).toBeEnabled();
    expect(screen.getByText("The code has changed.")).toBeInTheDocument();
  });

  test("an empty editor cannot be verified", async () => {
    renderRescan();
    await screen.findByTestId("code-editor");

    fireEvent.change(screen.getByTestId("code-editor"), { target: { value: "   " } });

    expect(screen.getByRole("button", { name: "Verify fix" })).toBeDisabled();
  });

  test("Reset to original undoes the changes", async () => {
    const user = userEvent.setup();
    renderRescan();
    await screen.findByTestId("code-editor");

    fireEvent.change(screen.getByTestId("code-editor"), { target: { value: FIXED } });
    await user.click(screen.getByRole("button", { name: "Reset to original" }));

    expect(screen.getByTestId("code-editor")).toHaveValue(ORIGINAL);
    expect(screen.getByRole("button", { name: "Verify fix" })).toBeDisabled();
  });

  test("sends the new code and opens the comparison", async () => {
    const user = userEvent.setup();
    rescanScan.mockResolvedValue({ scan: { _id: "scan2" } });
    renderRescan();
    await screen.findByTestId("code-editor");

    fireEvent.change(screen.getByTestId("code-editor"), { target: { value: FIXED } });
    await user.click(screen.getByRole("button", { name: "Verify fix" }));

    expect(await screen.findByText("compare scan1 to scan2")).toBeInTheDocument();
    expect(rescanScan).toHaveBeenCalledWith("scan1", FIXED);
  });

  test("a failed verification shows the message and keeps the edited code", async () => {
    const user = userEvent.setup();
    rescanScan.mockRejectedValue({
      response: { data: { message: "Too many scan requests. Please wait a minute and try again." } },
    });
    renderRescan();
    await screen.findByTestId("code-editor");

    fireEvent.change(screen.getByTestId("code-editor"), { target: { value: FIXED } });
    await user.click(screen.getByRole("button", { name: "Verify fix" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/too many scan requests/i);
    expect(screen.getByTestId("code-editor")).toHaveValue(FIXED);
    expect(screen.getByRole("button", { name: "Verify fix" })).toBeEnabled();
  });

  test("a scan that cannot be loaded shows an error and a link back", async () => {
    getScan.mockRejectedValue({ response: { data: { message: "Scan not found." } } });
    renderRescan();

    expect(await screen.findByRole("alert")).toHaveTextContent("Scan not found.");
    expect(screen.getByRole("link", { name: "← Back to history" })).toHaveAttribute(
      "href",
      "/history"
    );
  });
});