import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { explainFindings } from "../services/scanService";
import { makeAi, makeFinding } from "../test/fixtures";
import FindingCard from "./FindingCard";

vi.mock("../services/scanService", () => ({
  explainFindings: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
});

const generated = (ai = makeAi()) => ({
  success: true,
  results: [{ findingId: "f1", status: "generated", ai }],
});

describe("finding card: what the analyzer found", () => {
  test("shows the title, severity, type, position, rule and code", () => {
    render(<FindingCard finding={makeFinding()} scanId="scan1" />);

    expect(screen.getByRole("heading", { name: "Use of eval()" })).toBeInTheDocument();
    expect(screen.getByText("critical")).toBeInTheDocument();
    expect(screen.getByText("confirmed")).toBeInTheDocument();
    expect(screen.getByText("sample.js")).toBeInTheDocument();
    expect(screen.getByText("Line 16")).toBeInTheDocument();
    expect(screen.getByText("no-eval")).toBeInTheDocument();
    expect(screen.getByText("return eval(input);")).toBeInTheDocument();
    expect(screen.getByText("eval() runs text as code.")).toBeInTheDocument();
  });

  test("shows a line range for a block of code", () => {
    render(<FindingCard finding={makeFinding({ line: 3, endLine: 9 })} scanId="scan1" />);

    expect(screen.getByText("Lines 3-9")).toBeInTheDocument();
  });

  test("a potential finding asks the reader to check it", () => {
    render(
      <FindingCard
        finding={makeFinding({ kind: "potential", ruleId: "cs/hardcoded-secret" })}
        scanId="scan1"
      />
    );

    expect(screen.getByText("potential")).toBeInTheDocument();
    expect(screen.getByText(/pattern-based warning/i)).toBeInTheDocument();
  });

  test("a confirmed finding has no such warning", () => {
    render(<FindingCard finding={makeFinding()} scanId="scan1" />);

    expect(screen.queryByText(/pattern-based warning/i)).not.toBeInTheDocument();
  });
});

describe("finding card: AI explanation", () => {
  test("asks the AI for this one finding and shows the explanation", async () => {
    const user = userEvent.setup();
    explainFindings.mockResolvedValue(generated());
    render(<FindingCard finding={makeFinding()} scanId="scan1" />);

    await user.click(screen.getByRole("button", { name: "Explain with AI" }));

    expect(explainFindings).toHaveBeenCalledWith("scan1", ["f1"], false);

    const box = await screen.findByRole("region", { name: "AI explanation" });
    expect(box).toHaveTextContent("eval() runs text as computer code.");
    expect(box).toHaveTextContent("The input is passed to eval without any check.");
    expect(box).toHaveTextContent("An attacker could run their own code.");
    expect(box).toHaveTextContent("Remove eval and use JSON.parse for data.");
    expect(box).toHaveTextContent("return JSON.parse(input);");
    expect(box).toHaveTextContent("Never use eval");
    expect(box).toHaveTextContent("test-model");
    expect(box).toHaveTextContent(/AI can make mistakes/i);

    // The analyzer result is still there
    expect(screen.getByText("return eval(input);")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Regenerate explanation" })).toBeInTheDocument();
  });

  test("an explanation that was saved earlier is shown at once", () => {
    render(<FindingCard finding={makeFinding({ ai: makeAi() })} scanId="scan1" />);

    expect(screen.getByRole("region", { name: "AI explanation" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Explain with AI" })).not.toBeInTheDocument();
    expect(explainFindings).not.toHaveBeenCalled();
  });

  test("regenerate asks the AI again", async () => {
    const user = userEvent.setup();
    explainFindings.mockResolvedValue(generated(makeAi({ explanation: "A fresh answer." })));
    render(<FindingCard finding={makeFinding({ ai: makeAi() })} scanId="scan1" />);

    await user.click(screen.getByRole("button", { name: "Regenerate explanation" }));

    expect(explainFindings).toHaveBeenCalledWith("scan1", ["f1"], true);
    expect(await screen.findByText("A fresh answer.")).toBeInTheDocument();
  });

  test("hides the corrected code section when there is no code change", async () => {
    const user = userEvent.setup();
    explainFindings.mockResolvedValue(generated(makeAi({ correctedCode: "" })));
    render(<FindingCard finding={makeFinding()} scanId="scan1" />);

    await user.click(screen.getByRole("button", { name: "Explain with AI" }));
    await screen.findByRole("region", { name: "AI explanation" });

    expect(screen.queryByText("Corrected code example")).not.toBeInTheDocument();
  });

  test("shows a waiting state while the AI answers", async () => {
    const user = userEvent.setup();
    let answer;
    explainFindings.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    render(<FindingCard finding={makeFinding()} scanId="scan1" />);

    await user.click(screen.getByRole("button", { name: "Explain with AI" }));

    expect(screen.getByRole("button", { name: "Asking the AI..." })).toBeDisabled();

    await act(async () => {
      answer(generated());
    });

    expect(await screen.findByRole("region", { name: "AI explanation" })).toBeInTheDocument();
  });

  test("a failed request shows the message and keeps the analyzer result", async () => {
    const user = userEvent.setup();
    explainFindings.mockRejectedValue({
      response: {
        data: { message: "The free AI limit was reached. Please wait a minute and try again." },
      },
    });
    render(<FindingCard finding={makeFinding()} scanId="scan1" />);

    await user.click(screen.getByRole("button", { name: "Explain with AI" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("The free AI limit was reached.");
    expect(alert).toHaveTextContent("The analyzer explanation above is still valid.");
    expect(screen.queryByRole("region", { name: "AI explanation" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Explain with AI" })).toBeEnabled();
  });

  test("a finding that failed inside a successful request shows its message", async () => {
    const user = userEvent.setup();
    explainFindings.mockResolvedValue({
      success: true,
      results: [
        {
          findingId: "f1",
          status: "failed",
          error: "The AI answer was not in the expected format. Please try again.",
        },
      ],
    });
    render(<FindingCard finding={makeFinding()} scanId="scan1" />);

    await user.click(screen.getByRole("button", { name: "Explain with AI" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/not in the expected format/i);
  });

  test("AI text is shown as plain text: HTML in it never becomes a real element", () => {
    window.__xss = undefined;
    const attack = '<img src=x onerror="window.__xss = true">';

    const { container } = render(
      <FindingCard
        finding={makeFinding({ ai: makeAi({ explanation: attack, correctedCode: attack }) })}
        scanId="scan1"
      />
    );

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getAllByText(attack).length).toBeGreaterThan(0);
    expect(window.__xss).toBeUndefined();
  });
});