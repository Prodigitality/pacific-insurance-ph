"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, ArrowRight, FileCheck2, Inbox, Link2, Mail, Paperclip, Search } from "lucide-react";
import { MailboxPaneLayout } from "@/components/email/mailbox-pane-layout";
import { withMailboxPane } from "@/lib/communications/mailbox-view";
import { isPacificCrossNotice, PACIFIC_CROSS_NOTICE_LABEL } from "@/lib/gmail/matching";
import type { InboxListMessage, InboxReviewData } from "@/lib/gmail/review";
import { cn } from "@/lib/utils";
import { InboxMessageDetail } from "./message-detail";
import { InboxFreshness } from "./inbox-freshness";

export type CorrespondenceState = "Unassigned" | "Linked" | "Filed";
export function correspondenceState(message: Pick<InboxListMessage, "targetId" | "filedParts">): CorrespondenceState {
  return !message.targetId ? "Unassigned" : Object.keys(message.filedParts).length > 0 ? "Filed" : "Linked";
}

export function CorrespondenceBadge({ message }: { message: InboxListMessage }) {
  const state = correspondenceState(message);
  const Icon = state === "Filed" ? FileCheck2 : state === "Linked" ? Link2 : Inbox;
  return <span className={cn("inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold", state === "Unassigned" ? "border-amber-border bg-amber-soft text-amber" : state === "Filed" ? "border-green-border bg-green-soft text-green" : "border-border bg-surface-3 text-muted-foreground")}><Icon size={11} aria-hidden="true" />{state}</span>;
}

const receiptDay = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", timeZone: "Asia/Manila" });

export function InboxWorkspace({ data, showPane }: { data: InboxReviewData; showPane: boolean }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CorrespondenceState | "All">("All");
  const query = search.trim().toLowerCase();
  const visible = data.messages.filter((message) =>
    (filter === "All" || correspondenceState(message) === filter) &&
    (!query || [message.subject, message.fromAddress, message.fromName].some((value) => value.toLowerCase().includes(query))),
  );
  const filters: (CorrespondenceState | "All")[] = data.canLink ? ["All", "Unassigned", "Linked", "Filed"] : ["All", "Linked", "Filed"];
  const selectedQuery = data.selected ? `&message=${encodeURIComponent(data.selected.id)}` : "";

  const rowHref = (message: InboxListMessage) => withMailboxPane(`/inbox?page=${data.page}&message=${encodeURIComponent(message.id)}`, true);
  return <section aria-label="Inbox" className="flex min-h-0 flex-1 flex-col gap-3 max-[800px]:gap-2 [&>div:not(.grid)]:mb-0 [&>div:not(.grid)]:shrink-0">
    <InboxFreshness key={data.revision} revision={data.revision} selectedMessageId={data.selected?.id ?? null} page={data.page} />
    <MailboxPaneLayout showPane={showPane} controlsId="inbox-reading-pane" listLabel="Correspondence list" list={<>
        <div className="shrink-0 border-b border-border bg-card p-3">
          <div className="mb-3 flex items-center justify-between gap-3 text-[11px] tabular-nums text-subtle">
            <span>Page <strong className="font-semibold text-foreground">{data.page}</strong></span>
            <span>100 / page</span>
          </div>
          <label className="flex h-9 items-center gap-2 rounded-[7px] border border-border-strong px-2.5 text-subtle focus-within:border-brand focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-brand-soft-2">
            <span className="sr-only">Search inbox on this page</span>
            <Search size={15} className="shrink-0" aria-hidden="true" />
            <input type="search" className="min-w-0 w-full bg-transparent text-[13px] text-foreground outline-none placeholder:text-subtle" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search" />
          </label>
          <div aria-label="Filter correspondence state" className="mt-3 flex flex-wrap gap-0.5 rounded-lg bg-surface-3 p-[3px]">
            {filters.map((item) => (
              <button key={item} type="button" aria-pressed={filter === item} onClick={() => setFilter(item)} className={cn("min-h-[30px] flex-1 whitespace-nowrap rounded-md px-[5px] py-1 text-[11.5px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand", filter === item ? "bg-card text-brand-hover" : "text-muted-foreground hover:bg-hover")}>
                {item}
              </button>
            ))}
          </div>
        </div>
        <div aria-label="Email list" role="region" tabIndex={0} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
              {visible.length === 0 ? <div className="p-6 text-[13px] leading-relaxed text-muted-foreground"><Inbox size={25} className="mb-3 text-subtle" aria-hidden="true" /><p className="font-semibold text-foreground">{data.messages.length ? "No matching correspondence" : data.page > 1 ? "No older correspondence" : "No correspondence available"}</p><p className="mt-1">{data.messages.length ? "Try another search or state filter, or browse another page." : data.page > 1 ? "You have reached the end of the available messages. Return to the previous page for newer correspondence." : data.canLink ? "Enable incoming mail in Settings and sync new correspondence. Only mail received after enablement is imported." : "An Admin must link relevant incoming mail to an authorized record before it appears here."}</p></div> : (
                // Gmail-style rows: one line when the list is wide; below 560px of list width the
                // subject and snippet drop under the sender. Unread (per staff member) is bold on white,
                // read rows rest on the quiet tint at normal weight.
                <ul className="@container [&>li:last-child>a]:border-b-0">{visible.map((message) => {
                  const { unread } = message;
                  const state = correspondenceState(message);
                  const StateIcon = state === "Filed" ? FileCheck2 : state === "Linked" ? Link2 : Inbox;
                  return <li key={message.id}>
                    <Link href={rowHref(message)} scroll={false} aria-current={message.id === data.selected?.id ? "page" : undefined} className={cn("flex min-h-10 flex-wrap items-center gap-x-2.5 border-b border-border-soft px-3 py-[6px] text-[13px] text-foreground no-underline hover:bg-hover aria-[current=page]:!bg-brand-soft focus-visible:relative focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring @max-[560px]:gap-y-0.5", !unread && "bg-surface-2")}>
                      <span title={state} className={cn("flex shrink-0 items-center justify-center", state === "Unassigned" ? "text-amber" : state === "Filed" ? "text-green" : "text-muted-foreground")}><StateIcon size={14} aria-hidden="true" /><span className="sr-only">{state}</span></span>
                      <span className={cn("shrink-0 truncate @min-[561px]:w-[150px] @max-[560px]:min-w-0 @max-[560px]:flex-1", unread ? "font-bold" : "font-normal text-foreground/85")} title={message.fromAddress}>{unread && <span className="sr-only">Unread, </span>}{message.fromName || message.fromAddress || "Sender not provided"}</span>
                      <span className="min-w-0 flex-1 truncate @max-[560px]:order-last @max-[560px]:basis-full @max-[560px]:pl-6 @max-[560px]:text-[12.5px]">
                        <span className={unread ? "font-bold" : "font-normal text-foreground/85"}>{message.subject || "(No subject)"}</span>
                        {message.snippet && <span className="text-subtle"> – {message.snippet}</span>}
                      </span>
                      <span className="flex shrink-0 items-center gap-[5px]">
                        {isPacificCrossNotice(message.fromAddress) && <span title={PACIFIC_CROSS_NOTICE_LABEL} className="inline-flex items-center text-blue"><Mail size={12} aria-hidden="true" /><span className="sr-only">{PACIFIC_CROSS_NOTICE_LABEL}</span></span>}
                        {message.isAutoReply && <span title="Automatic reply" className="inline-flex items-center text-[10px] font-[650]">A<span className="sr-only">utomatic reply</span></span>}
                        {message.attachmentCount > 0 && <span title={`${message.attachmentCount} attachments`} className="inline-flex items-center text-subtle"><Paperclip size={12} aria-hidden="true" /><span className="sr-only">{message.attachmentCount} attachments</span></span>}
                        <time dateTime={message.receivedAt} className={cn("whitespace-nowrap text-[11px] tabular-nums", unread ? "font-bold text-foreground" : "text-subtle")}>{receiptDay.format(new Date(message.receivedAt))}</time>
                      </span>
                    </Link>
                  </li>;
                })}</ul>
              )}
        </div>
        {(data.page > 1 || data.mayHaveNextPage) && <nav aria-label="Correspondence pages" className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-2.5 text-xs font-semibold">
          {data.page > 1 ? <Link href={withMailboxPane(`/inbox?page=${data.page - 1}${selectedQuery}`, showPane)} scroll={false} className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-brand-hover hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"><ArrowLeft size={13} aria-hidden="true" />Newer</Link> : <span />}
          {data.mayHaveNextPage && <Link href={withMailboxPane(`/inbox?page=${data.page + 1}${selectedQuery}`, showPane)} scroll={false} className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-brand-hover hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring">Older<ArrowRight size={13} aria-hidden="true" /></Link>}
        </nav>}
    </>} detail={data.selected
      ? <InboxMessageDetail key={data.selected.id} data={data} message={data.selected} />
      : <div className="flex min-h-full flex-col items-center justify-center px-6 text-center"><Mail size={32} className="mb-4 text-subtle" aria-hidden="true" /><h2 className="text-base font-semibold">Correspondence belongs with its record</h2><p className="mt-2 max-w-sm text-[13px] leading-relaxed text-muted-foreground">Select a message to read the original text, inspect attachments and review the evidence associated with a client.</p></div>} />
  </section>;
}
