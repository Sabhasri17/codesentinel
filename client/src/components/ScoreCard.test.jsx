import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { makeScore } from "../test/fixtures";
import ScoreCard from "./ScoreCard";

describe("score card", () => {
  test("shows the score, the rating and the four parts of the score", () => {
    render(<ScoreCard score={makeScore()} />);

    expect(
      screen.getByRole("img", { name: "Quality score 59 out of 100" })
    ).toBeInTheDocument();
    expect(screen.getByText("Needs improvement")).toBeInTheDocument();

    for (const [label, points] of [
      ["Bugs and security", "30 / 50"],
      ["Complexity", "18 / 20"],
      ["Duplication", "15 / 15"],
      ["Maintainability", "12 / 15"],
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText(points)).toBeInTheDocument();
    }
  });

  test("shows why the score is limited", () => {
    render(<ScoreCard score={makeScore()} />);

    expect(screen.getByText("Score limit")).toBeInTheDocument();
    expect(screen.getByText(/limited to 59/)).toBeInTheDocument();
  });

  test("does not show a limit when none was applied", () => {
    render(
      <ScoreCard
        score={makeScore({
          total: 95,
          adjustment: 0,
          cap: { applied: false, limit: 100, reason: null },
        })}
      />
    );

    expect(screen.queryByText("Score limit")).not.toBeInTheDocument();
  });

  test("says clearly that this is not an industry-standard metric", () => {
    render(<ScoreCard score={makeScore()} />);

    expect(screen.getByText(/not an industry-standard metric/i)).toBeInTheDocument();
  });

  test("explains how the score is calculated, with the real weights", () => {
    render(<ScoreCard score={makeScore()} />);

    expect(screen.getByText("How is this score calculated?")).toBeInTheDocument();
    expect(screen.getByText(/critical 5, warning 2, suggestion 0.5/)).toBeInTheDocument();
    expect(screen.getByText(/counts 50% of that/)).toBeInTheDocument();
  });

  test.each([
    [80, "score-good"],
    [65, "score-fair"],
    [40, "score-poor"],
  ])("a score of %i uses the %s color", (total, className) => {
    render(<ScoreCard score={makeScore({ total })} />);

    expect(screen.getByRole("img")).toHaveClass(className);
  });
});