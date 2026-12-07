import type * as SentEmailModule from "@/lib/communications/sent-email";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/current-user", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/gmail/access", () => ({ getGmailReadAccess: vi.fn(), getGmailSendAccess: vi.fn() }));
vi.mock("@/lib/gmail/api", () => ({ gmailRequest: vi.fn() }));
vi.mock("@/lib/gmail/reply", () => ({ getReplyDraft: vi.fn() }));
vi.mock("@/app/(app)/email/actions", () => ({ checkEmailSendAction: vi.fn() }));
vi.mock("@/lib/gmail/review", () => {
  class InboxReviewError extends Error {
    constructor(message: string, public readonly status = 400) { super(message); }
  }
  return { InboxReviewError, requireInboxActor: vi.fn() };
});
vi.mock("next/navigation", () => ({
  notFound: vi.fn(() => { throw new Error("NEXT_NOT_FOUND"); }),
  redirect: vi.fn((to: string) => { throw new Error(`NEXT_REDIRECT ${to}`); }),
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/lib/communications/sent-email", async (importOriginal) => ({
  ...await importOriginal<typeof SentEmailModule>(),
  sentEmailService: { page: vi.fn(), detail: vi.fn() },
}));

import { OutboundEmailError } from "@/lib/communications/outbound-email";
import { sentEmailService } from "@/lib/communications/sent-email";
import type { SentEmailDetail, SentEmailPage } from "@/lib/communications/sent-email.types";
import { requireInboxActor } from "@/lib/gmail/review";
import SentEmailRoute from "./page";

const ID = "11111111-2222-4333-8444-555555555555";
const OTHER = "22222222-2222-4333-8444-555555555555";
const staff = { id: "u1", role: "Assistant", status: "Active", appRole: "staff" };

const listPage: SentEmailPage = {
  page: 1,
  hasNext: false,
  messages: [ID, OTHER].map((id, index) => ({
    id, clientId: "c1", clientName: "Acme", clientReference: null, actorName: "Staff One",
    toRecipients: [`person${index}@example.test`, "second@example.test"], ccRecipients: ["copy@example.test"], subject: `Listed subject ${index}`, targetKind: "client", targetId: "c1",
    originType: "contact", effectiveState: "unknown", occurredAt: "2026-11-18T01:00:00.000Z", createdAt: "2026-11-18T00:00:00.000Z",
    acceptedAt: null, attachmentCount: 0, effectsPending: true, threadMismatch: false,
  })),
};

const detail: SentEmailDetail = {
  email: {
    origin: { type: "contact" } as SentEmailDetail["email"]["origin"],
    id: ID, communicationId: "comm-1", state: "unknown", toRecipients: ["person0@example.test", "second@example.test"], ccRecipients: ["copy@example.test"], subject: "Detail subject",
    body: "Exact sent body", attachments: [], errorCode: null, acceptedAt: null, gmailThreadId: null,
    effectsPending: false, threadMismatch: false, canRepeat: false,
  },
  clientId: "c1", clientName: "Acme", clientReference: null, actorName: "Staff One", targetKind: "client", targetId: "c1",
  createdAt: "2026-11-18T00:00:00.000Z", dispatchStartedAt: "2026-11-18T01:00:00.000Z",
};

async function render(params: Record<string, string | string[] | undefined>): Promise<string> {
  return renderToStaticMarkup(await SentEmailRoute({ searchParams: Promise.resolve(params) }));
}

beforeEach(() => {
  vi.mocked(requireInboxActor).mockReset().mockResolvedValue(staff as never);
  vi.mocked(sentEmailService.page).mockReset().mockResolvedValue(listPage);
  vi.mocked(sentEmailService.detail).mockReset().mockResolvedValue(detail);
});

describe("Sent email route", () => {
  it("renders the filtered list beside the selected message", async () => {
    const html = await render({ status: "all", q: "acme", message: ID });
    expect(sentEmailService.page).toHaveBeenCalledWith({ query: "acme", status: "all", from: null, to: null, page: 1 });
    expect(sentEmailService.detail).toHaveBeenCalledWith(ID);
    expect(html).toContain("Listed subject 1");
    expect(html).toContain("Exact sent body");
    expect(html).toContain("second@example.test");
    expect(html).toContain("copy@example.test");
    expect(html).toContain(">CC<");
    expect(html).toContain("Workflow update pending");
    expect(html).toContain("Outcome unknown");
    expect(html).toContain('aria-expanded="true"');
  });

  it("starts list-only without a selection", async () => {
    const html = await render({});
    expect(sentEmailService.detail).not.toHaveBeenCalled();
    expect(html).toContain("Listed subject 0");
    expect(html).toContain('aria-expanded="false"');
  });

  it("never widens invalid filters into a list query", async () => {
    const html = await render({ status: "bogus", message: ID });
    expect(sentEmailService.page).not.toHaveBeenCalled();
    expect(html).toContain("Invalid filters");
    expect(html).toContain("Exact sent body");
  });

  it("keeps Agents out", async () => {
    vi.mocked(requireInboxActor).mockResolvedValue({ ...staff, role: "Agent", appRole: "agent" } as never);
    await expect(render({})).rejects.toThrow("NEXT_NOT_FOUND");
    expect(sentEmailService.page).not.toHaveBeenCalled();
    expect(sentEmailService.detail).not.toHaveBeenCalled();
  });

  it("answers 404 for a selected message outside the actor's access", async () => {
    vi.mocked(sentEmailService.detail).mockRejectedValue(new OutboundEmailError("Not found.", 404));
    await expect(render({ message: ID })).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
