"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { I } from "./icons";
import { Btn } from "./primitives";

/** Header button that shows/hides a page's activity drawer, with the entry count. */
export function ActivityDrawerButton({ count, open, onClick }: { count: number; open: boolean; onClick: () => void }) {
  return (
    <Btn onClick={onClick} aria-expanded={open} aria-haspopup="dialog">
      <I.clock size={15} /> Recent activity
      {count > 0 && <span className="rounded-full bg-surface-3 px-1.5 text-[11px] font-semibold tabular-nums text-muted-foreground">{count}</span>}
    </Btn>
  );
}

/** Activity outside the page flow: full-height right drawer; Esc, close button or backdrop dismiss it. */
export function ActivityDrawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black/25" onMouseDown={onClose}>
      <aside role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className="absolute inset-y-0 right-0 flex w-[400px] max-w-[92vw] flex-col border-l border-border bg-card shadow-pop">
        <div className="flex items-center justify-between gap-3 border-b border-border-soft px-[18px] py-3">
          <h2 className="flex items-center gap-2 text-[14.5px] font-[650]"><I.clock size={16} className="text-muted-foreground" /> {title}</h2>
          <button type="button" onClick={onClose} aria-label={`Close ${title.toLowerCase()}`} autoFocus className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30">
            <I.x size={15} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}
