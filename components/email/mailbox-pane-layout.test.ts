import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MailboxPaneLayout } from "./mailbox-pane-layout";

function markup(showPane: boolean): string {
  return renderToStaticMarkup(createElement(MailboxPaneLayout, {
    showPane,
    controlsId: "inbox-reading-pane",
    listLabel: "Correspondence list",
    list: createElement("ul", { "aria-label": "Rows" }, createElement("li", null, "Row one")),
    detail: createElement("textarea", { "aria-label": "Reply", defaultValue: "Draft reply" }),
  }));
}

/** Opening tag of the element carrying `id="…"` in server markup. */
function openingTag(html: string, id: string): string {
  const start = html.lastIndexOf("<", html.indexOf(`id="${id}"`));
  return html.slice(start, html.indexOf(">", start) + 1);
}

const HIDDEN = /\shidden(=""|[\s>])/;
const INERT = /\sinert(=""|[\s>])/;

describe("MailboxPaneLayout", () => {
  it("keeps the reading pane mounted but hidden and inert when toggled off", () => {
    const html = markup(false);
    const pane = openingTag(html, "inbox-reading-pane");
    expect(pane).toMatch(HIDDEN);
    expect(pane).toMatch(INERT);
    expect(pane).toContain('tabindex="-1"');
    expect(html).toContain("Draft reply");
    expect(html.match(/Row one/g)).toHaveLength(1);
  });

  it("exposes the same reading pane beside a single list when shown", () => {
    const html = markup(true);
    const pane = openingTag(html, "inbox-reading-pane");
    expect(pane).toContain('role="region"');
    expect(pane).toContain('aria-label="Message reading pane"');
    expect(pane).toContain('tabindex="0"');
    expect(pane).not.toMatch(HIDDEN);
    expect(pane).not.toMatch(INERT);
    expect(html).toContain('<aside aria-label="Correspondence list"');
    expect(html.match(/Row one/g)).toHaveLength(1);
    expect(html.match(/Draft reply/g)).toHaveLength(1);
  });
});
