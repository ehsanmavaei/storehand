import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HomePage from "@/app/(marketing)/page";

describe("HomePage", () => {
  it("shows the product headline", async () => {
    render(
      <HomePage
        searchParams={Promise.resolve({})}
      />,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Run your store by asking." }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: "Try the demo" })).toBeDefined();
  });
});
