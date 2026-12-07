import Link from "next/link";
import type { ReactNode } from "react";
import {
  AlertTriangle, ArrowLeft, ArrowRight, CheckCheck, CircleHelp, CircleX, Clock, ExternalLink, FileText, Paperclip, Search, Send, Unlink2,
  type LucideIcon,
} from "lucide-react";

import { INPUT, SEL, TONE_BADGE } from "@/components/hub/primitives";
import { withMailboxPane } from "@/lib/communications/mailbox-view";
import {
  EMAIL_SEND_ERROR_MESSAGES, emailSendStatusLabel, gmailThreadUrl, SENDER_MAILBOX, type EmailSendState,
} from "@/lib/communications/outbound-email.types";
import {
  DEFAULT_SENT_EMAIL_FILTERS, originLabel, SEND_STATE_SHORT_LABELS, SENT_EMAIL_MAX_QUERY, SENT_EMAIL_PAGE_SIZE,
  SENT_EMAIL_PATH, SENT_EMAIL_STATUS_LABELS, SENT_EMAIL_STATUSES, sentEmailUrl,
  type SentEmailDetail, type SentEmailFilters, type SentEmailPage, type SentEmailSummary,
} from "@/lib/communications/sent-email.types";
import { cn } from "@/lib/utils";
import { MailboxPaneLayout } from "./mailbox-pane-layout";
import { SentEmailCheck } from "./sent-email-check";

const dateTime = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
const rowDay = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric", timeZone: "Asia/Manila" });
const LINK = "font-semibold text-brand-hover underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring";
const PAGE_LINK = "inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-brand-hover hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring";

const STATE_TONE: Record<EmailSendState, string> = {
  accepted: TONE_BADGE.green,
  prepared: TONE_BADGE.slate,
  sending: TONE_BADGE.blue,
  failed: TONE_BADGE.red,
  unknown: TONE_BADGE.amber,
};

/** Recorded send outcome only: none of these imply delivery or that the recipient read it. */
const STATE_ICON: Record<EmailSendState, { Icon: LucideIcon; tone: string }> = {
  accepted: { Icon: CheckCheck, tone: "text-green" },
  prepared: { Icon: FileText, tone: "text-slate" },
  sending: { Icon: Clock, tone: "text-blue" },
  failed: { Icon: CircleX, tone: "text-red" },
  unknown: { Icon: CircleHelp, tone: "text-amber" },
};

function StateBadge({ state }: { state: EmailSendState }) {
  return <span className={cn("inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 text-[10.5px] font-semibold", STATE_TONE[state])}>{SEND_STATE_SHORT_LABELS[state]}</span>;
}

function RowFlag({ Icon, label, className }: { Icon: LucideIcon; label: string; className: string }) {
  return <span title={label} className={cn("inline-flex items-center", className)}><Icon size={12} aria-hidden="true" /><span className="sr-only">{label}</span></span>;
}

/** Which recorded time a row's date is: never a delivery claim. */
function occurredLabel(row: Pick<SentEmailSummary, "effectiveState" | "acceptedAt" | "occurredAt" | "createdAt">): string {
  if (row.acceptedAt) return "Accepted";
  return row.occurredAt !== row.createdAt ? "Dispatch started" : "Prepared";
}

function formatSize(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function clientLabel(name: string, reference: string | null): string {
  return reference ? `${name} · ${reference}` : name;
}

function describeFilters(filters: SentEmailFilters): string {
  const parts = [SENT_EMAIL_STATUS_LABELS[filters.status]];
  if (filters.query) parts.push(`matching “${filters.query}”`);
  if (filters.from || filters.to) parts.push(`${filters.from ?? "any date"} to ${filters.to ?? "today"}`);
  return parts.join(" · ");
}

/** One GET form: the visible search and the Filters disclosure submit together. Applying clears selection but keeps pane mode. */
function SentToolbar({ filters, pageNumber, showPane }: { filters: SentEmailFilters; pageNumber: number; showPane: boolean }) {
  const active = (filters.status !== DEFAULT_SENT_EMAIL_FILTERS.status ? 1 : 0) + (filters.from ? 1 : 0) + (filters.to ? 1 : 0);
  return (
    <form action={SENT_EMAIL_PATH} method="get" role="search" aria-label="Filter sent email" className="max-h-[50%] shrink-0 overflow-y-auto border-b border-border bg-card p-3">
      <input type="hidden" name="pane" value={showPane ? "show" : "hide"} />
      <div className="mb-3 flex items-center justify-between gap-3 text-[11px] tabular-nums text-subtle">
        <span>Page <strong className="font-semibold text-foreground">{pageNumber}</strong></span>
        <span>{SENT_EMAIL_PAGE_SIZE} / page</span>
      </div>
      <label className="flex h-9 items-center gap-2 rounded-[7px] border border-border-strong px-2.5 text-subtle focus-within:border-brand focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-brand-soft-2">
        <span className="sr-only">Search recipient or subject</span>
        <Search size={15} className="shrink-0" aria-hidden="true" />
        <input type="search" name="q" defaultValue={filters.query} maxLength={SENT_EMAIL_MAX_QUERY} placeholder="Search" className="min-w-0 w-full bg-transparent text-[13px] text-foreground outline-none placeholder:text-subtle" />
      </label>
      <details className="group mt-3 text-[11.5px]">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-md px-1 py-0.5 font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <ArrowRight size={12} aria-hidden="true" className="transition-transform group-open:rotate-90" />
          Filters{active > 0 && <span className="text-subtle"> · {active} active</span>}
        </summary>
        <div className="mt-2 grid grid-cols-2 items-end gap-2">
          <label className="col-span-2 text-[11px] font-semibold text-muted-foreground">Status
            <select name="status" defaultValue={filters.status} className={cn(SEL, "mt-1 w-full")}>
              {SENT_EMAIL_STATUSES.map((status) => <option key={status} value={status}>{SENT_EMAIL_STATUS_LABELS[status]}</option>)}
            </select>
          </label>
          <label className="min-w-0 text-[11px] font-semibold text-muted-foreground">From
            <input type="date" max="9999-12-31" name="from" defaultValue={filters.from ?? ""} className={cn(INPUT, "mt-1 px-2")} />
          </label>
          <label className="min-w-0 text-[11px] font-semibold text-muted-foreground">To
            <input type="date" max="9999-12-31" name="to" defaultValue={filters.to ?? ""} className={cn(INPUT, "mt-1 px-2")} />
          </label>
          <div className="col-span-2 flex gap-2">
            <button type="submit" className="h-8 rounded-md bg-brand px-3 text-xs font-semibold text-on-brand hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">Apply</button>
            <Link href={withMailboxPane(SENT_EMAIL_PATH, showPane)} scroll={false} className="inline-flex h-8 items-center rounded-md border border-border-strong bg-card px-3 text-xs font-semibold hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring">Clear</Link>
          </div>
        </div>
      </details>
    </form>
  );
}

function SentRow({ row, filters, selected }: { row: SentEmailSummary; filters: SentEmailFilters; selected: boolean }) {
  const { Icon, tone } = STATE_ICON[row.effectiveState];
  const state = SEND_STATE_SHORT_LABELS[row.effectiveState];
  const subject = row.subject || "(No subject)";
  const recorded = `${occurredLabel(row)} ${dateTime.format(new Date(row.occurredAt))}`;
  return (
    <li>
      <Link href={withMailboxPane(sentEmailUrl(filters, row.id), true)} scroll={false} aria-current={selected ? "page" : undefined} className="grid min-h-10 grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-2 border-b border-border-soft px-3 py-[5px] text-foreground no-underline hover:bg-hover aria-[current=page]:bg-brand-soft focus-visible:relative focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
        <span title={state} className={cn("flex items-center justify-center", tone)}><Icon size={14} aria-hidden="true" /><span className="sr-only">{state}</span></span>
        <span className="grid min-w-0 grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)] items-baseline gap-1.5">
          <span className="truncate text-xs font-[650] text-foreground" title={`To: ${row.toRecipients.join(", ")}${row.ccRecipients.length ? `; CC: ${row.ccRecipients.join(", ")}` : ""}`}>
            <span className="sr-only">To: </span>{row.toRecipients.join(", ")}{row.ccRecipients.length > 0 && <span> · CC: {row.ccRecipients.join(", ")}</span>}
          </span>
          <span className="truncate text-xs font-medium text-muted-foreground" title={subject}>{subject}</span>
        </span>
        <span className="flex items-center gap-[5px] text-subtle">
          {row.effectsPending && <RowFlag Icon={AlertTriangle} label="Workflow update pending" className="text-amber" />}
          {row.threadMismatch && <RowFlag Icon={Unlink2} label="Different Gmail thread" className="text-amber" />}
          {row.attachmentCount > 0 && <RowFlag Icon={Paperclip} label={`${row.attachmentCount} attachments`} className="" />}
          <span className="sr-only">{occurredLabel(row)}</span>
          <time dateTime={row.occurredAt} title={recorded} className="whitespace-nowrap text-[10px] tabular-nums">{rowDay.format(new Date(row.occurredAt))}</time>
        </span>
      </Link>
    </li>
  );
}

function SentList({ filters, filterError, page, selectedId, showPane }: {
  filters: SentEmailFilters;
  filterError: string | null;
  page: SentEmailPage | null;
  selectedId: string | null;
  showPane: boolean;
}) {
  return (
    <>
      <SentToolbar filters={filters} pageNumber={page?.page ?? filters.page} showPane={showPane} />
      <div aria-label="Email list" role="region" tabIndex={0} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
        {filterError ? (
          <div role="alert" className={cn("m-3 rounded-md border p-4 text-[13px]", TONE_BADGE.amber)}>
            <p className="flex items-center gap-2 font-semibold"><AlertTriangle size={15} aria-hidden="true" />Invalid filters</p>
            <p className="mt-1">{filterError}</p>
            <Link href={withMailboxPane(SENT_EMAIL_PATH, showPane)} scroll={false} className={cn(LINK, "mt-2 inline-block")}>Clear filters</Link>
          </div>
        ) : page && (page.messages.length === 0 ? (
          <div className="p-6 text-[13px] leading-relaxed text-muted-foreground">
            <Send size={24} className="mb-3 text-subtle" aria-hidden="true" />
            <p className="font-semibold text-foreground">{page.page > 1 ? "No emails on this page" : "No emails match these filters"}</p>
            <p className="mt-1">Showing: {describeFilters(filters)}. {page.page > 1 ? "Return to the previous page." : "Try another status, search or date range."}</p>
          </div>
        ) : (
          <ul aria-label="Sent emails" className="[&>li:last-child>a]:border-b-0">
            {page.messages.map((row) => <SentRow key={row.id} row={row} filters={filters} selected={row.id === selectedId} />)}
          </ul>
        ))}
      </div>
      {page && (page.page > 1 || page.hasNext) && (
        <nav aria-label="Sent email pages" className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-2.5 text-xs font-semibold">
          {page.page > 1
            ? <Link href={withMailboxPane(sentEmailUrl({ ...filters, page: page.page - 1 }), showPane)} scroll={false} className={PAGE_LINK}><ArrowLeft size={13} aria-hidden="true" />Newer</Link>
            : <span />}
          {page.hasNext && <Link href={withMailboxPane(sentEmailUrl({ ...filters, page: page.page + 1 }), showPane)} scroll={false} className={PAGE_LINK}>Older<ArrowRight size={13} aria-hidden="true" /></Link>}
        </nav>
      )}
    </>
  );
}

function Meta({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid grid-cols-[9rem_minmax(0,1fr)] gap-2 py-1 max-[520px]:grid-cols-1 max-[520px]:gap-0"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-words">{children}</dd></div>;
}

function SentDetail({ detail, backHref }: { detail: SentEmailDetail; backHref: string }) {
  const { email } = detail;
  const uncertain = email.state === "unknown" || email.state === "sending" || email.effectsPending;
  const error = email.state === "failed" || email.state === "unknown" ? (email.errorCode && EMAIL_SEND_ERROR_MESSAGES[email.errorCode]) : null;
  return (
    <article aria-labelledby="sent-detail-subject" className="p-4">
      <Link href={backHref} scroll={false} className={cn(LINK, "mb-3 inline-flex items-center gap-1 text-xs")}><ArrowLeft size={13} aria-hidden="true" />Back to list</Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id="sent-detail-subject" className="min-w-0 break-words text-lg font-bold">{email.subject || "(No subject)"}</h2>
        <div className="flex flex-wrap items-center gap-2"><StateBadge state={email.state} />
          {email.gmailThreadId && <a href={gmailThreadUrl(email.gmailThreadId)} target="_blank" rel="noreferrer" className={cn(LINK, "inline-flex items-center gap-1 text-xs")}>Open in Gmail<ExternalLink size={12} aria-hidden="true" /></a>}
        </div>
      </div>
      <div className={cn("mt-3 rounded-md border px-3 py-2 text-[12.5px]", email.state === "failed" ? TONE_BADGE.red : email.state === "accepted" && !email.effectsPending && !email.threadMismatch ? "border-border bg-surface-2" : TONE_BADGE.amber)}>
        <p>{emailSendStatusLabel(email)}</p>
        {error && <p className="mt-1">{error}</p>}
        {email.effectsPending && <p className="mt-1">Gmail accepted it, but the related workflow update has not been applied yet. Check status to finish it.</p>}
        {email.threadMismatch && <p className="mt-1">{EMAIL_SEND_ERROR_MESSAGES.gmail_send_thread_mismatch}</p>}
        {uncertain && <div className="mt-2"><SentEmailCheck id={email.id} /></div>}
      </div>
      <dl className="mt-4 text-[12.5px]">
        <Meta label="From">{SENDER_MAILBOX}</Meta>
        <Meta label="To"><ul className="font-semibold">{email.toRecipients.map((address) => <li key={address} className="break-all">{address}</li>)}</ul></Meta>
        {email.ccRecipients.length > 0 && <Meta label="CC"><ul>{email.ccRecipients.map((address) => <li key={address} className="break-all">{address}</li>)}</ul></Meta>}
        <Meta label="Client"><Link href={`/clients/${detail.clientId}`} className={LINK}>{clientLabel(detail.clientName, detail.clientReference)}</Link></Meta>
        <Meta label="Workflow">{originLabel(email.origin.type)} · {detail.targetKind} <span className="font-mono text-[11px] text-subtle">{detail.targetId}</span></Meta>
        <Meta label="Staff">{detail.actorName}</Meta>
        <Meta label="Prepared"><time dateTime={detail.createdAt}>{dateTime.format(new Date(detail.createdAt))}</time></Meta>
        {detail.dispatchStartedAt && <Meta label="Dispatch started"><time dateTime={detail.dispatchStartedAt}>{dateTime.format(new Date(detail.dispatchStartedAt))}</time></Meta>}
        {email.acceptedAt && <Meta label="Accepted by Gmail"><time dateTime={email.acceptedAt}>{dateTime.format(new Date(email.acceptedAt))}</time></Meta>}
      </dl>
      <section aria-label="Message" className="mt-4 rounded-md border border-border bg-card p-3">
        <pre className="whitespace-pre-wrap break-words font-sans text-[13px] leading-relaxed">{email.body}</pre>
      </section>
      <section aria-labelledby="sent-detail-files" className="mt-4">
        <h3 id="sent-detail-files" className="text-[11px] font-bold uppercase tracking-[0.05em] text-subtle">Attachments</h3>
        {email.attachments.length === 0 ? <p className="mt-1 text-[12.5px] text-muted-foreground">No attachments.</p> : (
          <>
            <ul className="mt-1 space-y-1 text-[12.5px]">
              {email.attachments.map((file, index) => (
                <li key={`${file.fileName}-${index}`} className="flex flex-wrap items-center gap-2"><Paperclip size={12} className="text-subtle" aria-hidden="true" /><span className="break-all font-semibold">{file.fileName}</span><span className="text-subtle">{file.mimeType} · {formatSize(file.size)}</span></li>
              ))}
            </ul>
            <p className="mt-1 text-[11.5px] text-subtle">Recorded at send time. Open in Gmail to view the files as sent.</p>
          </>
        )}
      </section>
    </article>
  );
}

export function SentEmailWorkspace({
  filters, filterError, page, detail, showPane,
}: {
  filters: SentEmailFilters;
  filterError: string | null;
  page: SentEmailPage | null;
  detail: SentEmailDetail | null;
  showPane: boolean;
}) {
  const listFilters = filterError ? DEFAULT_SENT_EMAIL_FILTERS : filters;
  return (
    <section aria-label="Sent email" className="flex min-h-0 flex-1 flex-col">
      <MailboxPaneLayout
        showPane={showPane}
        controlsId="sent-reading-pane"
        listLabel="Sent email list"
        list={<SentList filters={listFilters} filterError={filterError} page={page} selectedId={detail?.email.id ?? null} showPane={showPane} />}
        detail={detail
          ? <SentDetail key={detail.email.id} detail={detail} backHref={withMailboxPane(sentEmailUrl(listFilters), false)} />
          : (
            <div className="flex min-h-full flex-col items-center justify-center px-6 text-center">
              <Send size={32} className="mb-4 text-subtle" aria-hidden="true" />
              <h2 className="text-base font-semibold">Outgoing evidence, as recorded</h2>
              <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-muted-foreground">Select an email to review its send outcome, exact message and attachments. Only emails sent through the CRM are listed; messages sent directly in Gmail are not included.</p>
            </div>
          )}
      />
    </section>
  );
}
