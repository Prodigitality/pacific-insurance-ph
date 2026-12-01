/**
 * Mailbox reading-pane mode, carried in the URL as `pane=show` / `pane=hide`.
 * Client-safe: used by the Inbox and Sent routes, their workspaces and Inbox refresh.
 */

const PANE_PARAM = "pane";
/** Placeholder origin for parsing relative application URLs; never returned to callers. */
const LOCAL_ORIGIN = "http://mailbox.local";

/**
 * Explicit `show`/`hide` wins. Absent, repeated or unrecognized values fall back to the
 * selection: ordinary entry is list-only, while selected-message deep links open the reader.
 */
export function mailboxPaneVisible(value: string | string[] | null | undefined, selectedId: string | null): boolean {
  const single = Array.isArray(value) ? (value.length === 1 ? value[0] : undefined) : value;
  if (single === "show") return true;
  if (single === "hide") return false;
  return !!selectedId;
}

/** Sets exactly one pane parameter on an application-relative URL, keeping path, query and fragment. */
export function withMailboxPane(href: string, visible: boolean): string {
  const url = new URL(href, LOCAL_ORIGIN);
  if (url.origin !== LOCAL_ORIGIN) throw new Error("Mailbox links must be application-relative.");
  url.searchParams.set(PANE_PARAM, visible ? "show" : "hide");
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Rebuilds the current mailbox URL from route search params, repeated values included. */
export function mailboxHref(pathname: string, params: Record<string, string | string[] | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) search.append(key, item);
  }
  const query = search.toString();
  return query ? `${pathname}?${query}` : pathname;
}
