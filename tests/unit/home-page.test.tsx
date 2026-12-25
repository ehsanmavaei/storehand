import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "@/app/(marketing)/page";

describe("HomePage", () => {
  it("shows the product headline", () => {
    render(<HomePage />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Run your store by asking." }),
    ).toBeDefined();
  });
});
