import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { sanitizePathParam } from '../../shared/sanitizePathParam';
import {
  assertFieldsResolved,
  assertListResolved,
  requireFullJid,
  requireJid,
  toEpochMs,
  toQueryParams,
  toStringList,
  clearingAsked,
  optionalParam,
  storedOptionalParam,
  subjectParam,
} from './params';
import type { RequestSpec } from './types';

/** Server-side cap on MarkChatReadDto.messageIds. */
const MAX_READ_MESSAGE_IDS = 100;

/**
 * Chat-level operations. These live under the session routes on the server
 * (`/api/sessions/:id/chats/...`) but are their own resource in the node,
 * because they act on a conversation rather than on the session itself.
 */
export async function buildChatRequest(
  this: IExecuteFunctions,
  operation: string,
  itemIndex: number,
): Promise<RequestSpec | null> {
  const sessionId = sanitizePathParam(
    this.getNodeParameter('sessionId', itemIndex) as string,
    'Session ID',
  );
  const base = `/api/sessions/${sessionId}/chats`;

  if (operation === 'list') {
    const options = this.getNodeParameter('chatListOptions', itemIndex, {}) as IDataObject;
    return { endpoint: base, method: 'GET', body: {}, qs: toQueryParams(options) };
  }

  // Clear Messages is the odd one out: it names its chat in the PATH, while every
  // other chat route carries it in the body.
  if (operation === 'clearMessages') {
    const chatId = requireJid(this, 'chatId', 'Chat ID', itemIndex);
    return {
      endpoint: `${base}/${encodeURIComponent(chatId)}/messages`,
      method: 'DELETE',
      body: {},
    };
  }

  // Every remaining operation posts the target chat in the body rather than the path.
  // Set State's DTO took a bare number before server 0.26.0, which requires the domain like the
  // other six. Both engines treat the indicator as best-effort, so an older gateway answered success
  // without sending anything. It stays unchecked here so that answer does not become a failure there.
  const chatId =
    operation === 'setState'
      ? requireJid(this, 'chatId', 'Chat ID', itemIndex)
      : requireFullJid(this, 'chatId', 'Chat ID', itemIndex);

  switch (operation) {
    case 'markRead': {
      const body: Record<string, unknown> = { chatId };
      // Omit the field entirely when nothing was named: the DTO sets `minItems: 1`,
      // so an empty array is refused, and `null` reaches the Baileys adapter and 400s.
      const messageIds = toStringList(
        optionalParam(this, 'readMessageIds', itemIndex),
        'Message IDs',
      );
      // The server refuses an empty array so that "named nothing" never reads as "the
      // newest message"; an expression that found no IDs must not collapse into it here.
      assertListResolved(
        this,
        storedOptionalParam(this, 'readMessageIds'),
        messageIds,
        'Message IDs',
        'To mark the chat read without naming messages, leave the field empty instead of using an expression.',
        itemIndex,
      );
      if (messageIds.length > 0) {
        if (messageIds.length > MAX_READ_MESSAGE_IDS) {
          throw new NodeOperationError(
            this.getNode(),
            `Mark Read accepts at most ${MAX_READ_MESSAGE_IDS} message IDs (got ${messageIds.length})`,
            { itemIndex },
          );
        }
        body.messageIds = messageIds;
      }
      return { endpoint: `${base}/read`, method: 'POST', body };
    }
    case 'markUnread':
      return { endpoint: `${base}/unread`, method: 'POST', body: { chatId } };
    case 'delete':
      // A POST, not a DELETE — the server takes the chat id in the body here.
      return { endpoint: `${base}/delete`, method: 'POST', body: { chatId } };
    case 'archive':
      // Always sent: the flag has no server-side default, so omitting it is a 400.
      return {
        endpoint: `${base}/archive`,
        method: 'POST',
        body: { chatId, archive: this.getNodeParameter('archive', itemIndex, true) as boolean },
      };
    case 'pin':
      return {
        endpoint: `${base}/pin`,
        method: 'POST',
        body: { chatId, pin: this.getNodeParameter('pin', itemIndex, true) as boolean },
      };
    case 'mute': {
      const unmute = clearingAsked(this, 'muteClear', 'Unmute', itemIndex);
      const raw = unmute
        ? ''
        : (subjectParam(this, 'muteUntil', 'Mute Until', 'Unmute', itemIndex) as string);
      // An expression that found nothing is not the empty field: it would unmute a chat
      // the workflow meant to mute. A real '' still unmutes, as a whole-value one does elsewhere.
      if (!unmute) {
        assertFieldsResolved(
          this,
          { muteUntil: raw },
          { muteUntil: 'Mute Until' },
          'To unmute, leave the field empty.',
          itemIndex,
        );
      }
      // The key is always present. Omitting it is a 400, while an explicit null is
      // how a chat is unmuted, so blank has to become null rather than disappear.
      const muteUntil = raw === '' ? null : toEpochMs(this, raw, 'Mute Until', itemIndex);
      if (muteUntil !== null && !Number.isSafeInteger(muteUntil)) {
        throw new NodeOperationError(
          this.getNode(),
          'Mute Until must be a whole epoch-millisecond timestamp in the valid range',
          { itemIndex },
        );
      }
      return { endpoint: `${base}/mute`, method: 'POST', body: { chatId, muteUntil } };
    }
    case 'setState': {
      // 'typing'/'recording' show the indicator, 'paused' clears it.
      const state = this.getNodeParameter('chatState', itemIndex, 'typing') as string;
      return { endpoint: `${base}/typing`, method: 'POST', body: { chatId, state } };
    }
    default:
      return null;
  }
}
