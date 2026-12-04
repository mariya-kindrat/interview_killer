import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { PracticeHeading } from "@/features/shell/PracticeHeading";

test("renders the product heading", () => {
  render(<PracticeHeading />);
  expect(
    screen.getByRole("heading", { name: "Interview Killer" }),
  ).toBeInTheDocument();
});
