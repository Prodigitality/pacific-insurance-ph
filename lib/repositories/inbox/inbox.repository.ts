import type {
  CommitInboxSyncInput,
  EnableInboxSyncInput,
  FileInboxAttachmentInput,
  InboxCorrectionImpact,
  InboxCorrectionInput,
  InboxCorrectionTarget,
  InboxMessage,
  InboxNotificationInput,
  InboxSyncState,
  InboxTarget,
  InboxTargetKind,
} from "./inbox.entity";

/** Private service-role port. Actor access and lifecycle guards are enforced in SQL. */
export interface InboxRepository {
  getSyncState(): Promise<InboxSyncState | null>;
  enableSync(input: EnableInboxSyncInput, actorId: string): Promise<InboxSyncState>;
  updateWatch(googleSubject: string, expiresAt: string): Promise<void>;
  claimSync(leaseToken: string): Promise<InboxSyncState | null>;
  commitSync(input: CommitInboxSyncInput): Promise<void>;
  releaseSync(leaseToken: string, errorCode: string | null): Promise<void>;
  enqueueNotification(input: InboxNotificationInput): Promise<void>;
  getVisibleRevision(actorId: string): Promise<string>;
  listVisible(actorId: string, offset?: number): Promise<InboxMessage[]>;
  getVisible(id: string, actorId: string): Promise<InboxMessage | null>;
  /** Marks the message read in the CRM for everyone; returns its Gmail id when it was unread (or unknown), else null. */
  markRead(messageId: string, actorId: string): Promise<string | null>;
  /** Gmail ids of rows whose read state has never been observed, newest first. */
  listUnreadUnknown(limit: number): Promise<string[]>;
  listTargets(actorId: string): Promise<InboxTarget[]>;
  linkMessage(messageId: string, target: { kind: InboxTargetKind; id: string }, actorId: string): Promise<string>;
  getThreadTarget(googleSubject: string, gmailThreadId: string): Promise<InboxTarget | null>;
  fileAttachment(input: FileInboxAttachmentInput): Promise<string>;
  previewCorrection(messageId: string, target: InboxCorrectionTarget, actorId: string): Promise<InboxCorrectionImpact>;
  correctMessage(input: InboxCorrectionInput, actorId: string): Promise<string>;
}
