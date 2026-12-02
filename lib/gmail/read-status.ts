import "server-only";

import type { InboxMessage } from "@/lib/repositories/inbox/inbox.entity";
import { getGmailModifyAccess } from "./access";
import { gmailRequest } from "./api";

/**
 * CRM → Gmail half of read-status sync: clears UNREAD on the one message just opened in the CRM.
 * Requires the read-status (gmail.modify) grant; without it this throws and Gmail keeps its label.
 */
export async function markGmailMessageRead(message: Pick<InboxMessage, "googleSubject" | "gmailMessageId">): Promise<void> {
  const access = await getGmailModifyAccess();
  if (access.googleSubject !== message.googleSubject) throw new Error("gmail_identity_mismatch");
  await gmailRequest(`messages/${message.gmailMessageId}/modify`, { method: "POST", body: { removeLabelIds: ["UNREAD"] }, access });
}
