"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Narrowest list and reader the divider can produce; the list default stays `calc(40% - 50px)`. */
const MIN_LIST = 240;
const MIN_READER = 320;
const STEP = 24;
/** One remembered split for both mailboxes, per browser. */
const STORAGE_KEY = "pi_mailbox_list_width";

/**
 * Joined mailbox surface: a list column plus an optional reading pane. The reading pane stays
 * mounted (hidden and inert) when toggled off so in-progress state such as an unsent reply survives;
 * the tree shape is identical in both modes so React never remounts either side. On desktop the
 * divider between them drags (or arrow-keys) to resize the list; double-click resets it.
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
  const surfaceRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLElement>(null);
  /** Chosen list width in px; null keeps the proportional default. */
  const [listWidth, setListWidth] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  // localStorage is client-only: restore after mount so server and client markup match.
  useEffect(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- SSR-safe preference restore
    if (Number.isFinite(saved) && saved >= MIN_LIST) setListWidth(saved);
  }, []);

  const clamp = (px: number) => {
    const total = surfaceRef.current?.getBoundingClientRect().width ?? Infinity;
    return Math.round(Math.max(MIN_LIST, Math.min(px, total - MIN_READER)));
  };
  const commit = (px: number | null) => {
    setListWidth(px);
    if (px === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, String(px));
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging || !surfaceRef.current) return;
    setListWidth(clamp(event.clientX - surfaceRef.current.getBoundingClientRect().left));
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    setDragging(false);
    if (listWidth !== null) commit(listWidth);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const current = listWidth ?? listRef.current?.getBoundingClientRect().width ?? MIN_LIST;
    const next =
      event.key === "ArrowLeft" ? current - STEP
      : event.key === "ArrowRight" ? current + STEP
      : event.key === "Home" ? MIN_LIST
      : event.key === "End" ? Infinity
      : null;
    if (next === null) {
      if (event.key === "Enter") commit(null);
      return;
    }
    event.preventDefault();
    commit(clamp(next));
  };

  return (
    <div
      ref={surfaceRef}
      style={listWidth === null ? undefined : { ["--mailbox-list-w" as string]: `min(${listWidth}px, calc(100% - ${MIN_READER}px))` }}
      className={cn(
        "grid min-h-0 min-w-0 flex-1 grid-rows-[minmax(0,1fr)] items-stretch gap-0 overflow-hidden rounded-[10px] border border-border bg-card",
        showPane
          ? "grid-cols-[var(--mailbox-list-w,minmax(240px,calc(40%_-_50px)))_minmax(0,1fr)] max-[800px]:grid-cols-1 max-[800px]:grid-rows-[minmax(140px,0.8fr)_minmax(0,1.4fr)]"
          : "grid-cols-1",
        dragging && "cursor-col-resize select-none",
      )}
    >
      <aside
        aria-label={listLabel}
        ref={listRef}
        className={cn(
          "relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden",
          showPane && "border-r border-border max-[800px]:border-b max-[800px]:border-r-0",
        )}
      >
        {list}
        {showPane && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-controls={controlsId}
            aria-label="Resize reading pane"
            aria-valuemin={MIN_LIST}
            aria-valuenow={listWidth ?? undefined}
            tabIndex={0}
            title="Drag to resize · double-click to reset"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onDoubleClick={() => commit(null)}
            onKeyDown={onKeyDown}
            className={cn(
              "group absolute inset-y-0 right-0 z-10 w-[7px] cursor-col-resize touch-none outline-none max-[800px]:hidden",
              "after:absolute after:inset-y-0 after:right-0 after:w-[3px] after:transition-colors hover:after:bg-brand/40 focus-visible:after:bg-brand",
              dragging && "after:bg-brand",
            )}
          />
        )}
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
