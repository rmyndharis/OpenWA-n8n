import type { IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { sanitizePathParam } from '../../shared/sanitizePathParam';
import { resolveMediaSource, type MediaParamNames } from '../media';
import {
  asText,
  readIdempotencyKeyHeader,
  requireJid,
  requireText,
  textLength,
  toStringList,
} from './params';
import type { RequestSpec } from './types';

const STATUS_IMAGE_MEDIA: MediaParamNames = {
  source: 'statusImageSource',
  binaryProperty: 'statusImageBinaryProperty',
  url: 'statusImageUrl',
  urlLabel: 'Image URL',
  base64: 'statusImageBase64',
  mimeType: 'statusImageMimeType',
};
const STATUS_VOICE_MEDIA: MediaParamNames = {
  source: 'statusVoiceSource',
  binaryProperty: 'statusVoiceBinaryProperty',
  url: 'statusVoiceUrl',
  urlLabel: 'Audio URL',
  base64: 'statusVoiceBase64',
  mimeType: 'statusVoiceMimeType',
};
const STATUS_VIDEO_MEDIA: MediaParamNames = {
  source: 'statusVideoSource',
  binaryProperty: 'statusVideoBinaryProperty',
  url: 'statusVideoUrl',
  urlLabel: 'Video URL',
  base64: 'statusVideoBase64',
  mimeType: 'statusVideoMimeType',
};

const MAX_TEXT_LENGTH = 4096;
const MAX_CAPTION_LENGTH = 1024;
const MAX_RECIPIENTS = 256;

/**
 * Reads the optional recipient list shared by all three send operations.
 *
 * WhatsApp Status is never posted to a group, so these are `@c.us`/`@lid` JIDs.
 * The Baileys engine requires an explicit list and honors it. whatsapp-web.js
 * does NOT: it posts to the whole contact list whether a list is given or not,
 * and the server logs a warning when one is supplied. Treat a recipient list as
 * an audience restriction on Baileys only.
 */
function getRecipients(ctx: IExecuteFunctions, itemIndex: number): string[] | undefined {
  const recipients = toStringList(
    ctx.getNodeParameter('statusRecipients', itemIndex, ''),
    'Recipients',
  );
  if (recipients.length === 0) {
    return undefined;
  }
  if (recipients.length > MAX_RECIPIENTS) {
    throw new NodeOperationError(
      ctx.getNode(),
      `Recipients cannot exceed ${MAX_RECIPIENTS} entries (got ${recipients.length})`,
      { itemIndex },
    );
  }
  return recipients;
}

/** Reads the optional caption shared by the image and video send operations. */
function getCaption(ctx: IExecuteFunctions, itemIndex: number): string | undefined {
  const caption = asText(ctx.getNodeParameter('statusCaption', itemIndex, ''), 'Caption');
  if (!caption) {
    return undefined;
  }
  if (textLength(caption) > MAX_CAPTION_LENGTH) {
    throw new NodeOperationError(
      ctx.getNode(),
      `Caption cannot exceed ${MAX_CAPTION_LENGTH} characters`,
      { itemIndex },
    );
  }
  return caption;
}

/**
 * WhatsApp Status (stories) — reading the status feed and posting text, image,
 * or video updates.
 */
export async function buildStatusRequest(
  this: IExecuteFunctions,
  operation: string,
  itemIndex: number,
): Promise<RequestSpec | null> {
  const sessionId = sanitizePathParam(
    this.getNodeParameter('sessionId', itemIndex) as string,
    'Session ID',
  );
  const base = `/api/sessions/${sessionId}/status`;

  switch (operation) {
    case 'list':
      return { endpoint: base, method: 'GET', body: {} };

    case 'getByContact': {
      const contactId = encodeURIComponent(
        requireJid(this, 'statusContactId', 'Contact ID', itemIndex),
      );
      return { endpoint: `${base}/${contactId}`, method: 'GET', body: {} };
    }

    case 'getMedia': {
      const statusId = sanitizePathParam(
        this.getNodeParameter('statusId', itemIndex) as string,
        'Status ID',
      );
      // The route streams the stored image or video bytes, not JSON.
      return {
        endpoint: `${base}/${statusId}/media`,
        method: 'GET',
        body: {},
        responseFormat: 'binary',
      };
    }

    case 'delete': {
      const statusId = sanitizePathParam(
        this.getNodeParameter('statusId', itemIndex) as string,
        'Status ID',
      );
      return { endpoint: `${base}/${statusId}`, method: 'DELETE', body: {} };
    }

    case 'sendText': {
      const body: Record<string, unknown> = {
        text: requireText(this, 'statusText', 'Status text', itemIndex, MAX_TEXT_LENGTH),
      };
      const backgroundColor = asText(
        this.getNodeParameter('statusBackgroundColor', itemIndex, ''),
        'Background colour',
      );
      if (backgroundColor) {
        body.backgroundColor = backgroundColor;
      }
      const rawFont: unknown = this.getNodeParameter('statusFont', itemIndex, -1);
      // -1 is the node's "leave to the server" sentinel; 0 is a real font index.
      // Reject booleans, arrays, objects, NaN, and non-integers instead of letting
      // JavaScript's `>= 0` coercion turn "" or false into 0.
      if (rawFont !== undefined && rawFont !== null && rawFont !== -1) {
        if (typeof rawFont === 'string') {
          const trimmed = rawFont.trim();
          if (trimmed !== '' && trimmed !== '-1') {
            const parsed = Number(trimmed);
            if (!Number.isInteger(parsed) || parsed < -1) {
              throw new NodeOperationError(
                this.getNode(),
                'Font must be an integer font ID or -1 for default',
                { itemIndex },
              );
            }
            if (parsed >= 0) {
              body.font = parsed;
            }
          }
        } else if (typeof rawFont === 'number') {
          if (!Number.isInteger(rawFont) || rawFont < -1) {
            throw new NodeOperationError(
              this.getNode(),
              'Font must be an integer font ID or -1 for default',
              { itemIndex },
            );
          }
          if (rawFont >= 0) {
            body.font = rawFont;
          }
        } else {
          throw new NodeOperationError(
            this.getNode(),
            'Font must be an integer font ID or -1 for default',
            { itemIndex },
          );
        }
      }
      const recipients = getRecipients(this, itemIndex);
      if (recipients) {
        body.recipients = recipients;
      }
      const headers = readIdempotencyKeyHeader(this, itemIndex);
      return {
        endpoint: `${base}/send-text`,
        method: 'POST',
        body,
        ...(headers ? { headers } : {}),
      };
    }

    case 'sendVoice': {
      // Like the image and video sends, the media nests under its own key rather
      // than sitting flat on the body.
      const body: Record<string, unknown> = {
        audio: await resolveMediaSource.call(
          this,
          itemIndex,
          STATUS_VOICE_MEDIA,
          'audio/ogg; codecs=opus',
        ),
      };
      const backgroundColor = asText(
        this.getNodeParameter('statusBackgroundColor', itemIndex, ''),
        'Background colour',
      );
      if (backgroundColor) {
        body.backgroundColor = backgroundColor;
      }
      const recipients = getRecipients(this, itemIndex);
      if (recipients) {
        body.recipients = recipients;
      }
      const headers = readIdempotencyKeyHeader(this, itemIndex);
      return {
        endpoint: `${base}/send-voice`,
        method: 'POST',
        body,
        ...(headers ? { headers } : {}),
      };
    }

    case 'sendImage':
    case 'sendVideo': {
      const isImage = operation === 'sendImage';
      // The media object nests under `image` / `video` rather than sitting flat
      // on the body, unlike the message send-* routes.
      const media = await resolveMediaSource.call(
        this,
        itemIndex,
        isImage ? STATUS_IMAGE_MEDIA : STATUS_VIDEO_MEDIA,
        isImage ? 'image/jpeg' : 'video/mp4',
      );
      const body: Record<string, unknown> = { [isImage ? 'image' : 'video']: media };
      const caption = getCaption(this, itemIndex);
      if (caption) {
        body.caption = caption;
      }
      const recipients = getRecipients(this, itemIndex);
      if (recipients) {
        body.recipients = recipients;
      }
      const headers = readIdempotencyKeyHeader(this, itemIndex);
      return {
        endpoint: `${base}/${isImage ? 'send-image' : 'send-video'}`,
        method: 'POST',
        body,
        ...(headers ? { headers } : {}),
      };
    }

    default:
      return null;
  }
}
