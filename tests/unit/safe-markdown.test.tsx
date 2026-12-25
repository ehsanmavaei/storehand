import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SafeMarkdown } from "@/components/assistant/safe-markdown";

describe("SafeMarkdown", () => {
  it("does not render raw HTML or remote images", () => {
    render(
      <SafeMarkdown text={'Hello <img src="https://evil.example/x.png"> ![x](https://evil.example/x.png) **there**'} />,
    );

    expect(screen.getByText(/Hello/).textContent).toContain("<img");
    expect(document.querySelector("img")).toBeNull();
    expect(screen.getByText("there").tagName).toBe("STRONG");
  });
});
