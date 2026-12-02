import { notFound, redirect } from "next/navigation";

import { MailboxPaneToggle } from "@/components/email/mailbox-pane-toggle";
import { MailboxTabs } from "@/components/email/mailbox-tabs";
import { SentEmailWorkspace } from "@/components/email/sent-email-workspace";
import { mailboxHref, mailboxPaneVisible, withMailboxPane } from "@/lib/communications/mailbox-view";
import { isEmailSender, OutboundEmailError } from "@/lib/communications/outbound-email";
import { parseSelectedMessage, parseSentEmailFilters, sentEmailService } from "@/lib/communications/sent-email";
import { DEFAULT_SENT_EMAIL_FILTERS, SENT_EMAIL_PATH, type SentEmailFilters } from "@/lib/communications/sent-email.types";
import { InboxReviewError, requireInboxActor } from "@/lib/gmail/review";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sent email · Pacific Insurance PH" };

export default async function SentEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireInboxActor().catch((error: unknown) => {
    if (error instanceof InboxReviewError && error.status === 401) redirect("/login");
    throw error;
  });
  // Agency-wide outgoing history is Admin/Staff only; Agents keep their scoped Inbox.
  if (!isEmailSender(actor)) notFound();

  const params = await searchParams;
  const selected = parseSelectedMessage(params);
  if (selected === "invalid") notFound();

  let filters: SentEmailFilters = DEFAULT_SENT_EMAIL_FILTERS;
  let filterError: string | null = null;
  try {
    filters = parseSentEmailFilters(params);
  } catch (error) {
    if (!(error instanceof OutboundEmailError)) throw error;
    filterError = error.message;
  }

  // The list sits beside the reader, so both load together; invalid filters never widen into a list query.
  const [detail, page] = await Promise.all([
    selected
      ? sentEmailService.detail(selected).catch((error: unknown) => {
        if (error instanceof OutboundEmailError && error.status === 404) notFound();
        throw error;
      })
      : null,
    filterError ? null : sentEmailService.page(filters),
  ]);
  const showPane = mailboxPaneVisible(params.pane, selected !== null);

  return <div className="viewport-page flex h-full min-h-0 flex-col gap-3 max-[800px]:gap-2">
    <div className="flex min-w-0 shrink-0 items-center justify-between gap-3 max-[800px]:gap-2 [&>button]:ml-auto [&>nav]:mb-0 [&>nav]:min-w-0 [&>nav]:flex-1 max-[800px]:[&>nav>a]:px-2 max-[800px]:[&>nav>a]:text-xs">
      <MailboxTabs current="sent" canViewSent />
      <MailboxPaneToggle visible={showPane} href={withMailboxPane(mailboxHref(SENT_EMAIL_PATH, params), !showPane)} controlsId="sent-reading-pane" />
    </div>
    <SentEmailWorkspace filters={filters} filterError={filterError} page={page} detail={detail} showPane={showPane} />
  </div>;
}
