import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { downloadReport } from "../services/scanService";
import { saveBlob } from "../utils/saveBlob";
import ReportButtons from "./ReportButtons";

vi.mock("../services/scanService", () => ({
  downloadReport: vi.fn(),
}));

// The real saveBlob needs a browser download, so only that function is replaced
vi.mock("../utils/saveBlob", async (importOriginal) => ({
  ...(await importOriginal()),
  saveBlob: vi.fn(),
}));

const renderButtons = () =>
  render(<ReportButtons scanId="scan1" fileName="sample.js" version={2} />);

beforeEach(() => {
  vi.resetAllMocks();
});

describe("report buttons", () => {
  test("downloads the HTML report with a clear file name", async () => {
    const user = userEvent.setup();
    const blob = new Blob(["<html></html>"]);
    downloadReport.mockResolvedValue(blob);
    renderButtons();

    await user.click(screen.getByRole("button", { name: "Download report (HTML)" }));

    expect(downloadReport).toHaveBeenCalledWith("scan1", "html");
    expect(saveBlob).toHaveBeenCalledWith(blob, "codesentinel-report-sample-v2.html");
  });

  test("downloads the Markdown report", async () => {
    const user = userEvent.setup();
    const blob = new Blob(["# report"]);
    downloadReport.mockResolvedValue(blob);
    renderButtons();

    await user.click(screen.getByRole("button", { name: "Download report (Markdown)" }));

    expect(downloadReport).toHaveBeenCalledWith("scan1", "md");
    expect(saveBlob).toHaveBeenCalledWith(blob, "codesentinel-report-sample-v2.md");
  });

  test("both buttons are disabled while a report is prepared", async () => {
    const user = userEvent.setup();
    let finish;
    downloadReport.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    renderButtons();

    await user.click(screen.getByRole("button", { name: "Download report (HTML)" }));

    expect(screen.getByRole("button", { name: "Preparing..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Download report (Markdown)" })).toBeDisabled();

    await act(async () => {
      finish(new Blob(["x"]));
    });

    expect(screen.getByRole("button", { name: "Download report (HTML)" })).toBeEnabled();
  });

  test("a failed download shows the message that was inside the file answer", async () => {
    const user = userEvent.setup();
    downloadReport.mockRejectedValue({
      response: {
        data: new Blob([JSON.stringify({ success: false, message: "Scan not found." })]),
      },
    });
    renderButtons();

    await user.click(screen.getByRole("button", { name: "Download report (HTML)" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Scan not found.");
    expect(saveBlob).not.toHaveBeenCalled();
  });

  test("explains how to get a PDF", () => {
    renderButtons();

    expect(screen.getByText(/Save as PDF/)).toBeInTheDocument();
  });
});