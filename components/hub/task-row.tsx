"use client";

import type { Task } from "@/lib/repositories/tasks/task.entity";
import { cn } from "@/lib/utils";
import { I } from "./icons";
import { Btn } from "./primitives";
import { TAG_TONE, taskBucket } from "./task-buckets";

/**
 * One task as the Tasks page and the dashboard's My tasks show it: the whole row toggles done,
 * then title — client, type tag, due (or completion) date, priority and linked record. Staff get
 * an Open draft button for renewal-email tasks; callers pass `onOpenDraft` only when allowed.
 */
export function TaskRow({ task: t, onToggle, onOpenDraft }: { task: Task; onToggle: () => void; onOpenDraft?: () => void }) {
  return (
    <div>
      <button type="button" onClick={onToggle} aria-pressed={t.done} className="flex w-full items-start gap-[11px] px-[18px] py-2 text-left transition-colors hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand/30">
        <span className={cn("mt-px grid size-[18px] shrink-0 place-items-center rounded-md border-[1.6px] transition-colors", t.done ? "border-brand bg-brand text-white" : "border-border-strong text-transparent")}>
          {t.done && <I.check size={13} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block text-[13px] font-[550] leading-snug", t.done && "text-subtle line-through")}>
            {t.title}
            {t.clientName && <span className="text-subtle"> — {t.clientName}</span>}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-subtle">
            <span className={cn("rounded-[5px] bg-surface-3 px-1.5 py-px text-[11px] font-[650]", TAG_TONE[t.tag] ?? "text-slate")}>{t.tag}</span>
            {t.done && t.completedDate ? `Done ${new Date(t.completedDate).toLocaleDateString("en-PH", { month: "short", day: "numeric" })}` : taskBucket(t.dueDate).meta}
            {t.priority === "High" && <span className="font-semibold text-red">· High</span>}
            {t.linkedRecordRef && <span className="font-mono text-[11px]">{t.linkedRecordRef}</span>}
          </span>
        </span>
      </button>
      {onOpenDraft && t.renewalDraftId && (
        <div className="px-[18px] pb-2 pl-[47px]">
          <Btn size="sm" variant="primary" onClick={onOpenDraft}>
            {t.renewalDraftStatus === "Draft" ? "Open draft" : "View draft"}
          </Btn>
        </div>
      )}
    </div>
  );
}
