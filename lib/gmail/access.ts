import "server-only";

import { getGmailRepository } from "@/lib/repositories/gmail";
import { getGmailConfig } from "./config";
import { checkGmailRefresh } from "./oauth";
import { classifyGoogleError, GmailAuthorizationError, requireModifyScope, requireReadScope, requireSendScope } from "./policy";
import { decryptToken, encryptToken } from "./token-crypto";

export interface GmailAccess {
  accessToken: string;
  googleSubject: string;
  oauthClientId: string;
}

type GmailCapability = "read" | "send" | "modify";

function requireCapability(capability: GmailCapability, scopes: string[]): void {
  if (capability === "send") requireSendScope(scopes);
  else if (capability === "modify") requireModifyScope(scopes);
  else requireReadScope(scopes);
}

/** Access tokens stay in server memory for one operation; never serialized or persisted. */
async function getGmailAccess(capability: GmailCapability): Promise<GmailAccess> {
  const config = getGmailConfig();
  const repo = getGmailRepository();
  const connection = await repo.getCredentials();
  if (!connection) throw new GmailAuthorizationError("not_connected", false);
  if (connection.status !== "connected") throw new GmailAuthorizationError("invalid_grant", true);
  if (connection.oauthClientId !== config.clientId || connection.mailboxEmail !== config.senderEmail) {
    throw new GmailAuthorizationError("identity_mismatch", true);
  }
  requireCapability(capability, connection.grantedScopes);
  const token = decryptToken(connection.refreshTokenCiphertext, config.encryptionKey, `gmail:refresh:${config.clientId}:${connection.googleSubject}`);
  try {
    if (connection.refreshTokenExpiresAt && Date.parse(connection.refreshTokenExpiresAt) <= Date.now()) {
      throw new GmailAuthorizationError("invalid_grant", true);
    }
    const checked = await checkGmailRefresh(config, token);
    if (checked.googleSubject !== connection.googleSubject || checked.mailboxEmail !== connection.mailboxEmail) {
      throw new GmailAuthorizationError("identity_mismatch", true);
    }
    if (checked.refreshToken !== token || checked.grantedScopes.length !== connection.grantedScopes.length || checked.grantedScopes.some((scope) => !connection.grantedScopes.includes(scope))) {
      const { id: _id, revision: _revision, updatedAt: _updatedAt, ...saved } = connection;
      const updated = await repo.saveConnection({
        ...saved,
        grantedScopes: checked.grantedScopes,
        refreshTokenCiphertext: encryptToken(checked.refreshToken, config.encryptionKey, `gmail:refresh:${config.clientId}:${connection.googleSubject}`),
        refreshTokenExpiresAt: checked.refreshTokenExpiresAt ?? connection.refreshTokenExpiresAt,
        lastCheckedAt: new Date().toISOString(), lastAuthErrorCode: null,
      }, connection.revision, connection.connectedBy);
      if (!updated) throw new GmailAuthorizationError("stale_connection", false);
    }
    requireCapability(capability, checked.grantedScopes);
    return { accessToken: checked.accessToken, googleSubject: checked.googleSubject, oauthClientId: config.clientId };
  } catch (error) {
    const safe = classifyGoogleError(error);
    if (safe.permanent) {
      // Revocation or a missing send grant affects every capability. A missing read grant alone never reaches this branch.
      await repo.recordCheck(connection.revision, connection.connectedBy, "reconnect_required", safe.code);
    }
    throw safe;
  }
}

export function getGmailReadAccess(): Promise<GmailAccess> {
  return getGmailAccess("read");
}

/** Sending alone never requires the read grant. */
export function getGmailSendAccess(): Promise<GmailAccess> {
  return getGmailAccess("send");
}

/** Only for clearing Gmail's UNREAD label; api.ts allows no other mutation. */
export function getGmailModifyAccess(): Promise<GmailAccess> {
  return getGmailAccess("modify");
}
