"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { beginGmailConnectionAction, checkGmailConnectionAction, enableIncomingGmailAction, syncIncomingGmailAction } from "@/app/(app)/settings/gmail-actions";
import { SENDER_MAILBOX } from "@/lib/communications/outbound-email.types";
import { GMAIL_CALLBACK_MESSAGES, type GmailConnectionStatus } from "@/lib/gmail/types";
import { Btn, Pill } from "@/components/hub/primitives";
import { I } from "@/components/hub/icons";
import type { Tone } from "@/components/hub/tone";

type State = { text: string; tone: Tone; hint?: string };

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-PH", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "—";

/**
 * Gmail mailbox status split by job: Sending and Incoming each show their state, facts and their one
 * action. States are short coloured labels; the policy explanation folds into one disclosure.
 */
export function GmailConnectionCard({ connection, canManage, callbackResult }: {
  connection: GmailConnectionStatus;
  canManage: boolean;
  callbackResult: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const callbackMessage = callbackResult && Object.hasOwn(GMAIL_CALLBACK_MESSAGES, callbackResult)
    ? GMAIL_CALLBACK_MESSAGES[callbackResult] : null;
  const unavailable = Boolean(connection.setupProblem || connection.loadProblem);

  const connect = () => startTransition(async () => {
    setNotice(null);
    try {
      const result = await beginGmailConnectionAction();
      if (!result.ok) setNotice(result.error);
    } catch {
      setNotice("Could not start Google authorization. Refresh this page and try again.");
    }
  });

  const check = () => startTransition(async () => {
    setNotice(null);
    try {
      const result = await checkGmailConnectionAction();
      setNotice(result.ok ? "Mailbox authorization checked." : result.error);
      router.refresh();
    } catch {
      setNotice("Could not check the mailbox. The last verified status is unchanged.");
    }
  });

  const incoming = (enable: boolean) => startTransition(async () => {
    setNotice(null);
    try {
      const result = await (enable ? enableIncomingGmailAction() : syncIncomingGmailAction());
      setNotice(result.ok ? result.data : result.error);
      router.refresh();
    } catch {
      setNotice("Incoming email could not be updated. Refresh this page and check the integration status.");
    }
  });

  const mailbox = connection.mailboxEmail ?? SENDER_MAILBOX;
  const connState: State = connection.status === "connected" ? { text: "Connected", tone: "green" }
    : connection.status === "reconnect_required" ? { text: "Reconnect required", tone: "amber" }
      : connection.status === "disconnected" ? { text: "Disconnected", tone: "slate" } : { text: "Status unavailable", tone: "slate" };
  // The send grant is the recorded one; Check connection verifies it with Google.
  const sending: State = connection.sendAuthorized
    ? { text: "Authorized", tone: "green" }
    : { text: "Not authorized", tone: "amber", hint: "Reconnect and approve sending." };
  const incomingState: State = connection.inboxLoadProblem ? { text: "Status unavailable", tone: "slate" }
    : connection.inbox?.enabled
      ? connection.inbox.lastError ? { text: "Needs attention", tone: "amber" } : connection.inbox.pending ? { text: "Catching up", tone: "blue" } : { text: "Enabled", tone: "green" }
      : { text: "Not enabled", tone: "slate" };
  const readSync: State = !connection.readAuthorized ? { text: "Not authorized", tone: "amber", hint: "Reconnect and approve read permission." }
    : connection.readStatusAuthorized ? { text: "Two-way", tone: "green" }
      : { text: "Gmail → CRM only", tone: "amber", hint: "Reconnect to let opening mail here mark it read in Gmail." };
  const incomingDisabled = pending || unavailable || !connection.readAuthorized || connection.status !== "connected" || Boolean(connection.inboxSetupProblem || connection.inboxLoadProblem) || !connection.inbox;
  const pill = (s: State) => <Pill tone={s.tone} size="sm" dot>{s.text}</Pill>;
  const fact = (label: string, value: string) => (
    <div className="flex items-baseline justify-between gap-4 border-b border-border-soft py-2 last:border-0">
      <dt className="shrink-0 text-[12.5px] text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-[13px] font-medium text-foreground">{value}</dd>
    </div>
  );
  const callout = (text: string) => <p role="alert" className="rounded-md border border-amber-border bg-amber-soft px-3 py-2 text-[12.5px] text-amber">{text}</p>;

  return (
    <section aria-labelledby="gmail-connection-title" className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-[9px] bg-brand-soft text-brand-hover"><I.mail size={17} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id="gmail-connection-title" className="text-[15px] font-bold">Gmail mailbox</h3>
            {pill(connState)}
          </div>
          <p className="break-all text-[13px] text-foreground">{mailbox}</p>
        </div>
        {canManage && (
          <Btn size="sm" variant={connection.status === "connected" && connection.readStatusAuthorized ? undefined : "primary"} disabled={pending || unavailable} onClick={connect}>
            {pending ? "Working…" : connection.status === "disconnected" ? "Connect Gmail" : "Reconnect"}
          </Btn>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 max-[700px]:grid-cols-1">
        <div className="rounded-lg border border-border p-4">
          <div className="mb-1 flex items-center justify-between gap-2"><h4 className="text-[13.5px] font-bold">Sending</h4>{pill(sending)}</div>
          <dl>{fact("Last checked", when(connection.lastCheckedAt))}</dl>
          {sending.hint && <p className="mt-1 text-[12px] text-amber">{sending.hint}</p>}
          {canManage && connection.status && connection.status !== "disconnected" && (
            <div className="mt-3"><Btn size="sm" disabled={pending || unavailable} onClick={check}>Check connection</Btn></div>
          )}
        </div>
        <div className="rounded-lg border border-border p-4">
          <div className="mb-1 flex items-center justify-between gap-2"><h4 className="text-[13.5px] font-bold">Incoming</h4>{pill(incomingState)}</div>
          <dl>
            {fact("Read status", readSync.text)}
            {fact("Last synced", when(connection.inbox?.lastSyncedAt ?? null))}
          </dl>
          {readSync.hint && <p className="mt-1 text-[12px] text-amber">{readSync.hint}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {canManage && (
              <Btn size="sm" disabled={incomingDisabled} onClick={() => incoming(!connection.inbox?.enabled)}>
                {connection.inbox?.enabled ? "Sync now" : "Enable incoming email"}
              </Btn>
            )}
            <Link href="/inbox" className="text-[12.5px] font-semibold text-brand-hover hover:underline">Open Inbox</Link>
          </div>
        </div>
      </div>

      {(connection.setupProblem || connection.loadProblem) && callout((connection.setupProblem ?? connection.loadProblem)!)}
      {connection.inbox?.lastError && callout("Incoming sync or watch renewal failed. Check authorization and topic permissions, then Sync now. Saved messages are kept.")}
      {(connection.inboxSetupProblem || connection.inboxLoadProblem) && callout((connection.inboxSetupProblem ?? connection.inboxLoadProblem)!)}
      {(notice || callbackMessage) && <p role="status" aria-live="polite" className="text-[12.5px] text-foreground">{notice ?? callbackMessage}</p>}
      {!canManage && <p className="text-[12px] text-muted-foreground">Only an Admin can connect or check this mailbox.</p>}

      <details className="group text-[12.5px]">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-semibold text-foreground hover:text-brand-hover [&::-webkit-details-marker]:hidden">
          <I.chevRight size={14} className="transition-transform group-open:rotate-90" /> What the CRM can do with this mailbox
        </summary>
        <ul className="mt-2 list-disc space-y-1 pl-9 leading-relaxed text-foreground">
          <li>Send individual emails after someone reviews them. Campaigns and bulk payment links are only logged.</li>
          <li>Read incoming mail from the day it’s enabled. Old mail isn’t imported.</li>
          <li>Mark a message read in Gmail when someone opens it here. Nothing is moved, labelled or deleted.</li>
          <li>Admins review unmatched mail. Linking records and filing PDFs always needs a person to confirm.</li>
        </ul>
      </details>
    </section>
  );
}
