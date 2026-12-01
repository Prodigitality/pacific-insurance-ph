import { describe, expect, it } from "vitest";
import { formatInboxBodyText } from "./body-display";

describe("Inbox reading whitespace", () => {
  it("collapses repeated empty and spacer-only lines to one paragraph break", () => {
    expect(formatInboxBodyText("First paragraph\n\n \t\n\u00a0\n\nSecond paragraph\n\n\n\nLast paragraph"))
      .toBe("First paragraph\n\nSecond paragraph\n\nLast paragraph");
  });

  it("preserves single line breaks, paragraph boundaries and quoted reply indentation", () => {
    const body = "Hello,\nPlease review.\n\n> Previous reply\n>   Indented item\n\nRegards";
    expect(formatInboxBodyText(body)).toBe(body);
  });

  it("keeps inline spacing, tabs and preformatted values intact", () => {
    const body = "Description     Amount\n  Premium\tPHP 1,000\n    Additional detail";
    expect(formatInboxBodyText(body)).toBe(body);
  });

  it("normalizes carriage returns without joining adjacent text lines", () => {
    expect(formatInboxBodyText("First\r\nSecond\r\n\r\n\r\nThird\rFourth"))
      .toBe("First\nSecond\n\nThird\nFourth");
  });
});
