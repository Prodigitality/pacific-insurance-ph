import { describe, expect, it } from "vitest";

import { mailboxHref, mailboxPaneVisible, withMailboxPane } from "./mailbox-view";

const ID = "11111111-2222-4333-8444-555555555555";

describe("mailboxPaneVisible", () => {
  it("shows only the list on ordinary entry without a selection", () => {
    expect(mailboxPaneVisible(undefined, null)).toBe(false);
  });

  it("opens the reader for selected-message deep links", () => {
    expect(mailboxPaneVisible(undefined, ID)).toBe(true);
  });

  it("lets an explicit value win over the selection", () => {
    expect(mailboxPaneVisible("hide", ID)).toBe(false);
    expect(mailboxPaneVisible("show", null)).toBe(true);
  });

  it("treats invalid or repeated values as absent", () => {
    expect(mailboxPaneVisible("SHOW", null)).toBe(false);
    expect(mailboxPaneVisible("", ID)).toBe(true);
    expect(mailboxPaneVisible(["hide", "show"], ID)).toBe(true);
    expect(mailboxPaneVisible(["show", "show"], null)).toBe(false);
    expect(mailboxPaneVisible([], ID)).toBe(true);
    expect(mailboxPaneVisible(["hide"], ID)).toBe(false);
  });
});

describe("withMailboxPane", () => {
  it("reopens a selected message even when the pane was hidden", () => {
    const href = withMailboxPane(`/inbox?page=2&message=${ID}&pane=hide`, true);
    const url = new URL(href, "http://x.test");
    expect(url.searchParams.getAll("pane")).toEqual(["show"]);
    expect(url.searchParams.get("message")).toBe(ID);
    expect(mailboxPaneVisible(url.searchParams.getAll("pane"), url.searchParams.get("message"))).toBe(true);
  });

  it("keeps path, filters, page, selection and fragment while setting exactly one pane value", () => {
    const href = withMailboxPane(`/inbox/sent?q=acme%20%26%20co&status=all&from=2026-11-01&to=2026-11-19&page=3&message=${ID}&pane=show&pane=hide#detail`, false);
    const url = new URL(href, "http://x.test");
    expect(url.pathname).toBe("/inbox/sent");
    expect(url.hash).toBe("#detail");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: "acme & co", status: "all", from: "2026-11-01", to: "2026-11-19", page: "3", message: ID, pane: "hide",
    });
    expect(url.searchParams.getAll("pane")).toEqual(["hide"]);
    expect(href.startsWith("/inbox/sent?")).toBe(true);
  });

  it("refuses URLs outside the application", () => {
    expect(() => withMailboxPane("https://example.com/inbox", true)).toThrow();
    expect(() => withMailboxPane("//example.com/inbox", true)).toThrow();
  });
});

describe("mailboxHref", () => {
  it("round-trips route params, including repeated and invalid values", () => {
    const href = mailboxHref("/inbox/sent", { status: "bogus", q: ["a", "b"], page: undefined, message: ID });
    const url = new URL(href, "http://x.test");
    expect(url.searchParams.get("status")).toBe("bogus");
    expect(url.searchParams.getAll("q")).toEqual(["a", "b"]);
    expect(url.searchParams.has("page")).toBe(false);
    expect(mailboxHref("/inbox", {})).toBe("/inbox");
  });
});
