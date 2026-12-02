import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { MailboxPaneToggle } from "@/components/email/mailbox-pane-toggle";
import { MailboxTabs } from "@/components/email/mailbox-tabs";
import { InboxWorkspace } from "@/components/inbox/inbox-workspace";
import { mailboxHref, mailboxPaneVisible, withMailboxPane } from "@/lib/communications/mailbox-view";
import { isEmailSender } from "@/lib/communications/outbound-email";
import { getInboxReviewData, InboxReviewError, requireInboxActor } from "@/lib/gmail/review";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inbox · Pacific Insurance PH" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireInboxActor().catch((error: unknown) => {
    if (error instanceof InboxReviewError && error.status === 401) redirect("/login");
    throw error;
  });
  const query = await searchParams;
  const page = typeof query.page === "string" ? Number(query.page) : 1;
  const selectedId = typeof query.message === "string" ? query.message : null;
  const data = await getInboxReviewData(actor.id, selectedId ?? undefined, page).catch((error: unknown) => {
    if (error instanceof InboxReviewError && error.status === 404) notFound();
    throw error;
  });
  // Inbox opens with the reading pane; an explicit pane=hide keeps it closed.
  const showPane = mailboxPaneVisible(query.pane, true);
  return <div className="viewport-page flex h-full min-h-0 flex-col gap-3 max-[800px]:gap-2">
    <div className="flex min-w-0 shrink-0 items-center justify-between gap-3 max-[800px]:gap-2 [&>button]:ml-auto [&>nav]:mb-0 [&>nav]:min-w-0 [&>nav]:flex-1 max-[800px]:[&>nav>a]:px-2 max-[800px]:[&>nav>a]:text-xs">
      <MailboxTabs current="inbox" canViewSent={isEmailSender(actor)} />
      <MailboxPaneToggle visible={showPane} href={withMailboxPane(mailboxHref("/inbox", query), !showPane)} controlsId="inbox-reading-pane" />
      {data.canLink && <Link href="/settings?tab=Integrations" className="ml-auto shrink-0 whitespace-nowrap rounded-md border border-border-strong bg-card px-3 py-2 text-xs font-semibold hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring max-[800px]:px-2 max-[800px]:py-1.5 max-[800px]:text-[11px]">Mailbox & sync settings</Link>}
    </div>
    <InboxWorkspace data={data} showPane={showPane} />
  </div>;
}
