import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Joined mailbox surface: a list column plus an optional reading pane. The reading pane stays
 * mounted (hidden and inert) when toggled off so in-progress state such as an unsent reply survives;
 * the tree shape is identical in both modes so React never remounts either side.
 */
export function MailboxPaneLayout({
  showPane, list, detail, controlsId, listLabel,
}: {
  showPane: boolean;
  /** Toolbar, scrolling list region and pagination; the column itself does not scroll. */
  list: ReactNode;
  detail: ReactNode;
  controlsId: string;
  listLabel: string;
}) {
  return (
    <div
      className={cn(
        "grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)] items-stretch gap-0 overflow-hidden rounded-[10px] border border-border bg-card",
        showPane
          ? "grid-cols-[minmax(240px,calc(40%_-_50px))_minmax(0,1fr)] max-[800px]:grid-cols-1 max-[800px]:grid-rows-[minmax(140px,0.8fr)_minmax(0,1.4fr)]"
          : "grid-cols-1",
      )}
    >
      <aside
        aria-label={listLabel}
        className={cn(
          "flex h-full min-h-0 min-w-0 flex-col overflow-hidden",
          showPane && "border-r border-border max-[800px]:border-b max-[800px]:border-r-0",
        )}
      >
        {list}
      </aside>
      <div
        id={controlsId}
        aria-label="Message reading pane"
        role="region"
        tabIndex={showPane ? 0 : -1}
        hidden={!showPane}
        inert={!showPane}
        className="relative min-h-0 min-w-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&>article]:min-h-full [&>article]:rounded-none [&>article]:border-0 [&>article]:shadow-none"
      >
        {detail}
      </div>
    </div>
  );
}
