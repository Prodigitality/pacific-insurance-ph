"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { toggleTaskAction } from "@/app/(app)/tasks/actions";
import type { Task } from "@/lib/repositories/tasks/task.entity";
import { cn } from "@/lib/utils";
import { I } from "../icons";
import { useOverlays } from "../overlays/overlay-provider";
import { RenewalEmailDraftModal } from "../overlays/renewal-email-draft";
import { usePersona } from "../persona";
import { Btn, Card, CountPill } from "../primitives";
import { BUCKET_LABEL, TAG_TONE, taskBucket, type TaskBucket } from "../task-buckets";
import { TaskRow } from "../task-row";

/**
 * Tasks board — three due-date columns over real tasks rows. Shares the table with the dashboard
 * My-tasks widget; the Add Task drawer writes into the same store.
 */
export function TasksBoard({ tasks }: { tasks: Task[] }) {
  const router = useRouter();
  const overlays = useOverlays();
  const [, startTransition] = useTransition();
  const persona = usePersona();
  const [draftId, setDraftId] = useState<string | null>(null);

  const toggle = (t: Task) =>
    startTransition(async () => {
      const res = await toggleTaskAction(t.id);
      if (!res.ok) overlays.toast("Couldn’t update task", res.error);
      else if (res.data.done && t.clientName)
        overlays.toast("Task completed", `Logged to ${t.clientName}’s timeline.`);
      router.refresh();
    });

  const cols: { key: TaskBucket; tone: string }[] = [
    { key: "overdue", tone: "red" },
    { key: "today", tone: "amber" },
    { key: "week", tone: "blue" },
  ];
  const open = tasks.filter((t) => !t.done).length;

  // Filters: Open by default; type chips list only tags present; counts follow the other filters.
  const [show, setShow] = useState<"open" | "done" | "all">("open");
  const [type, setType] = useState("All");
  const [highOnly, setHighOnly] = useState(false);
  const [q, setQ] = useState("");
  const doneCount = tasks.length - open;
  const byShow = (t: Task) => (show === "open" ? !t.done : show === "done" ? t.done : true);
  const types = useMemo(() => {
    const order = Object.keys(TAG_TONE);
    const present = [...new Set(tasks.map((t) => t.tag))];
    return present.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
  }, [tasks]);
  const ql = q.trim().toLowerCase();
  const matchesRest = (t: Task) =>
    (!highOnly || t.priority === "High") &&
    (!ql || [t.title, t.clientName, t.linkedRecordRef, t.tag, t.assigneeName].some((v) => v?.toLowerCase().includes(ql)));
  const typeCount = (tag: string) => tasks.filter((t) => byShow(t) && matchesRest(t) && (tag === "All" || t.tag === tag)).length;
  const visible = tasks.filter((t) => byShow(t) && matchesRest(t) && (type === "All" || t.tag === type));
  const filtersActive = show !== "open" || type !== "All" || highOnly || ql !== "";
  const clearFilters = () => {
    setShow("open");
    setType("All");
    setHighOnly(false);
    setQ("");
  };
  const SHOW_OPTIONS = [
    { id: "open" as const, label: "Open", n: open },
    { id: "done" as const, label: "Done", n: doneCount },
    { id: "all" as const, label: "All", n: tasks.length },
  ];
  const chip = (active: boolean) =>
    cn(
      "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25",
      active ? "border-brand bg-brand-soft text-brand-hover" : "border-border-strong bg-card text-muted-foreground hover:text-foreground",
    );
  const search = (
    <div className="flex h-8 min-w-[180px] flex-1 items-center gap-2 rounded-md border border-border-strong bg-surface px-2.5 text-muted-foreground focus-within:border-brand focus-within:ring-[3px] focus-within:ring-brand/20 sm:max-w-[260px]">
      <I.search size={15} />
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tasks, clients, refs…" aria-label="Search tasks" className="w-full bg-transparent text-[13px] text-foreground outline-none placeholder:text-subtle" />
    </div>
  );
  const highToggle = (
    <label className="flex cursor-pointer items-center gap-2 whitespace-nowrap text-[12.5px] font-semibold text-muted-foreground">
      <input type="checkbox" checked={highOnly} onChange={(e) => setHighOnly(e.target.checked)} className="size-4 accent-[var(--brand)]" />
      High priority only
    </label>
  );
  const toolbar = (
    <Card className="mb-3 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2.5 px-3.5 py-2.5">
      {search}
      <div role="group" aria-label="Show tasks" className="flex rounded-md border border-border bg-surface-3 p-0.5">
        {SHOW_OPTIONS.map((o) => (
          <button key={o.id} type="button" aria-pressed={show === o.id} onClick={() => setShow(o.id)} className={cn("inline-flex items-center gap-1.5 rounded-[5px] px-2.5 py-1 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/25", show === o.id ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground")}>
            {o.label}
            <span className="text-[11px] tabular-nums text-subtle">{o.n}</span>
          </button>
        ))}
      </div>
      <div role="group" aria-label="Task type" className="flex flex-wrap gap-1.5">
        {["All", ...types].map((tag) => (
          <button key={tag} type="button" aria-pressed={type === tag} onClick={() => setType(tag)} className={chip(type === tag)}>
            {tag === "All" ? "All types" : tag}
            <span className="text-[11px] tabular-nums opacity-70">{typeCount(tag)}</span>
          </button>
        ))}
      </div>
      {highToggle}
      <div className="ml-auto flex items-center gap-3 text-[12.5px] font-semibold">
        {filtersActive && <button type="button" onClick={clearFilters} className="text-brand-hover hover:text-brand">Reset</button>}
        <span className="whitespace-nowrap text-subtle">{visible.length} of {tasks.length}</span>
      </div>
    </Card>
  );
  const taskRow = (t: Task) => (
    <TaskRow key={t.id} task={t} onToggle={() => toggle(t)} onOpenDraft={persona.role !== "agent" ? () => setDraftId(t.renewalDraftId) : undefined} />
  );
  const emptyText = (n: number) => (n === 0 && filtersActive ? "No tasks match these filters." : "Nothing here.");
  // Columns fill the remaining height and scroll on their own; stacked on small screens, each keeps 220px.
  const board = (
    <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-[minmax(0,1fr)] gap-4 max-[1000px]:flex-none max-[1000px]:grid-cols-1 max-[1000px]:grid-rows-[repeat(3,minmax(220px,auto))]">
      {cols.map((c) => {
        const items = visible.filter((t) => taskBucket(t.dueDate).bucket === c.key);
        return (
          <Card key={c.key} className="flex min-h-0 flex-col overflow-hidden max-[1000px]:max-h-[420px]">
            <div className="flex shrink-0 items-center gap-2.5 border-b border-border-soft px-[18px] py-[13px]">
              <span className="size-2 rounded-full" style={{ background: `var(--${c.tone})` }} />
              <h3 className="text-[14.5px] font-[650]">{BUCKET_LABEL[c.key]}</h3>
              <CountPill>{items.length}</CountPill>
            </div>
            <div role="region" aria-label={`${BUCKET_LABEL[c.key]} tasks`} tabIndex={0} className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
              {items.length === 0 && <div className="px-[18px] py-3 text-[12.5px] text-subtle">{emptyText(items.length)}</div>}
              {items.map(taskRow)}
            </div>
          </Card>
        );
      })}
    </div>
  );
  const head = (
    <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-3">
      <h1 className="flex items-center gap-2.5 text-[21px] font-bold tracking-[-0.02em]">
        <span className="grid size-[30px] place-items-center rounded-[8px] bg-brand-soft text-brand-hover"><I.checkSquare size={17} /></span>
        Tasks
        <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11.5px] font-semibold tracking-normal text-muted-foreground">{open} open</span>
      </h1>
      <Btn variant="primary" onClick={() => overlays.openAddTask()}>
        <I.plus size={15} /> New task
      </Btn>
    </div>
  );
  const draftModal = persona.role !== "agent" && draftId && (
    <RenewalEmailDraftModal key={draftId} draftId={draftId} onClose={() => setDraftId(null)} />
  );

  return (
    <div className="viewport-page flex h-full min-h-0 flex-col overflow-y-auto">
      {head}
      {toolbar}
      {board}
      {draftModal}
    </div>
  );
}
