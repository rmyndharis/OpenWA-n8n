import type { IDataObject, IExecuteFunctions, INode } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { parseJsonParam } from '../../shared/jsonParam';
import { sanitizePathParam } from '../../shared/sanitizePathParam';
import { MAX_WEBHOOK_EVENTS, normalizeWebhookEvents } from '../../shared/webhookEvents';
import {
  isWebhookSecretMissing,
  normalizeWebhookSecret,
  WEBHOOK_SECRET_MISSING,
  webhookSecretProblem,
} from '../../shared/webhookSecret';
import {
  asText,
  assertFieldsResolved,
  LEAVE_UNCHANGED,
  LEAVE_UNSET,
  optionalNonBlank,
  toQueryParams,
  toStringList,
  optionalParam,
  storedOptionalParam,
} from './params';
import type { RequestSpec } from './types';

/**
 * Parses a JSON object field (headers, filters) supplied as text or already as an
 * object, so Create and Update read them the same way. Returns undefined when
 * nothing (or only whitespace) was supplied.
 */
function parseJsonObject(node: INode, raw: unknown, label: string, itemIndex: number): unknown {
  try {
    return parseJsonParam(raw);
  } catch {
    throw new NodeOperationError(node, `${label} must be valid JSON`, { itemIndex });
  }
}

/**
 * The fields that must hold a value once added. Filters and Headers keep 1.0.1's reading
 * of a real null as none, like typed "null"; only undefined, an expression that found
 * nothing, counts as missing for them.
 */
function fieldsNeedingValue(fields: Record<string, unknown>): IDataObject {
  return Object.fromEntries(
    Object.entries(fields as IDataObject).filter(
      ([key, value]) => !(value === null && (key === 'filters' || key === 'headers')),
    ),
  );
}

/** The events of a registration: the selection itself, or the text an expression built. */
function readEvents(node: INode, raw: unknown, itemIndex: number): string[] {
  const events = normalizeWebhookEvents(raw);
  if (events.length > MAX_WEBHOOK_EVENTS) {
    throw new NodeOperationError(
      node,
      `Events cannot exceed ${MAX_WEBHOOK_EVENTS} entries (got ${events.length})`,
      { itemIndex },
    );
  }
  return events;
}

function assertSecretLength(node: INode, secret: unknown, itemIndex: number): void {
  const problem = webhookSecretProblem(secret);
  if (problem) {
    throw new NodeOperationError(node, problem, { itemIndex });
  }
}

export async function buildWebhookRequest(
  this: IExecuteFunctions,
  operation: string,
  itemIndex: number,
): Promise<RequestSpec | null> {
  // These operations span sessions, so they are resolved before the Session ID
  // field is read — it is not shown for them.
  if (operation === 'listAll') {
    const options = this.getNodeParameter('webhookListOptions', itemIndex, {}) as IDataObject;
    return { endpoint: '/api/webhooks', method: 'GET', body: {}, qs: toQueryParams(options) };
  }

  if (operation === 'getDeliveryFailures') {
    // Its own collection, not the List All one: this route is the only of the
    // two that accepts a sessionId filter.
    const options = this.getNodeParameter('deliveryFailureOptions', itemIndex, {}) as IDataObject;
    return {
      endpoint: '/api/webhooks/delivery-failures',
      method: 'GET',
      body: {},
      qs: toQueryParams(options),
    };
  }

  if (operation === 'redriveDeliveryFailures') {
    const fields = this.getNodeParameter('redriveOptions', itemIndex, {}) as IDataObject;
    assertFieldsResolved(
      this,
      fields,
      { sessionId: 'Session ID', webhookId: 'Webhook ID', ids: 'Failure IDs', limit: 'Limit' },
      'Remove the option to leave the selection unrestricted.',
      itemIndex,
    );
    const body: Record<string, unknown> = {};
    for (const [key, label] of [
      ['sessionId', 'Session ID'],
      ['webhookId', 'Webhook ID'],
    ] as const) {
      const value = optionalNonBlank(
        this,
        fields[key] as string | undefined,
        label,
        itemIndex,
        128,
        'Remove the option to leave the selection unrestricted.',
      );
      if (value !== undefined) body[key] = value;
    }
    if (fields.ids !== undefined) {
      const ids = toStringList(fields.ids, 'Failure IDs');
      if (ids.length > 500 || ids.some((id) => [...id].length > 128)) {
        throw new NodeOperationError(
          this.getNode(),
          'Failure IDs accepts at most 500 IDs of at most 128 characters each',
          { itemIndex },
        );
      }
      body.ids = ids;
    }
    if (fields.limit !== undefined) {
      const limit = Number(fields.limit);
      if (
        !['number', 'string'].includes(typeof fields.limit) ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > 500
      ) {
        throw new NodeOperationError(this.getNode(), 'Limit must be an integer between 1 and 500', {
          itemIndex,
        });
      }
      body.limit = limit;
    }
    return { endpoint: '/api/webhooks/delivery-failures/redrive', method: 'POST', body };
  }

  const sessionId = sanitizePathParam(
    this.getNodeParameter('sessionId', itemIndex) as string,
    'Session ID',
  );

  if (operation === 'list') {
    return { endpoint: `/api/sessions/${sessionId}/webhooks`, method: 'GET', body: {} };
  }

  if (operation === 'get') {
    const webhookId = sanitizePathParam(
      this.getNodeParameter('webhookId', itemIndex) as string,
      'Webhook ID',
    );
    return {
      endpoint: `/api/sessions/${sessionId}/webhooks/${webhookId}`,
      method: 'GET',
      body: {},
    };
  }

  if (operation === 'create') {
    // Read as the Update operation reads them: an expression can resolve to a comma
    // separated text, which the gateway refuses as "events must be an array", and a URL
    // pasted with a trailing newline, which it refuses as not a URL.
    const events = readEvents(
      this.getNode(),
      this.getNodeParameter('events', itemIndex),
      itemIndex,
    );
    if (events.length === 0) {
      throw new NodeOperationError(this.getNode(), 'At least one event must be selected', {
        itemIndex,
      });
    }
    const url = asText(this.getNodeParameter('webhookUrl', itemIndex), 'URL');
    if (!url) {
      throw new NodeOperationError(this.getNode(), 'URL cannot be empty', { itemIndex });
    }
    const body: Record<string, unknown> = { url, events };
    const rawWebhookSecret: unknown = optionalParam(this, 'webhookSecret', itemIndex);
    assertSecretLength(this.getNode(), rawWebhookSecret, itemIndex);
    if (isWebhookSecretMissing(rawWebhookSecret, storedOptionalParam(this, 'webhookSecret'))) {
      throw new NodeOperationError(this.getNode(), WEBHOOK_SECRET_MISSING, { itemIndex });
    }
    const webhookSecret = normalizeWebhookSecret(rawWebhookSecret);
    if (webhookSecret !== undefined) {
      body.secret = webhookSecret;
    }
    // The same three optional fields the Update operation already exposes. Filters
    // are what let the gateway drop uninteresting events before they ever reach n8n.
    const createFields = this.getNodeParameter('webhookCreateFields', itemIndex, {}) as Record<
      string,
      unknown
    >;
    assertFieldsResolved(
      this,
      fieldsNeedingValue(createFields),
      {
        filters: 'Filters',
        headers: 'Headers',
        retryCount: 'Retry Count',
        secret: 'Webhook Secret',
      },
      LEAVE_UNSET,
      itemIndex,
      this.getNode().parameters.webhookCreateFields,
    );
    if (createFields.retryCount !== undefined) {
      body.retryCount = createFields.retryCount;
    }
    for (const [key, label] of [
      ['headers', 'Headers'],
      ['filters', 'Filters'],
    ] as const) {
      const parsed = parseJsonObject(this.getNode(), createFields[key], label, itemIndex);
      if (parsed !== undefined) {
        body[key] = parsed;
      }
    }
    return { endpoint: `/api/sessions/${sessionId}/webhooks`, method: 'POST', body };
  }

  if (operation === 'delete') {
    const webhookId = sanitizePathParam(
      this.getNodeParameter('webhookId', itemIndex) as string,
      'Webhook ID',
    );
    return {
      endpoint: `/api/sessions/${sessionId}/webhooks/${webhookId}`,
      method: 'DELETE',
      body: {},
    };
  }

  if (operation === 'update') {
    const webhookId = sanitizePathParam(
      this.getNodeParameter('webhookId', itemIndex) as string,
      'Webhook ID',
    );
    const body: Record<string, unknown> = {};
    const updateFields = this.getNodeParameter('updateFields', itemIndex, {}) as Record<
      string,
      unknown
    >;
    // Only forward the fields the user set — the server treats the PUT as a partial
    // update, so unspecified fields keep their current value.
    // A field with no value is refused before anything is read: the four scalar
    // fields are NOT NULL columns that answer 500 to a null.
    assertFieldsResolved(
      this,
      fieldsNeedingValue(updateFields),
      {
        active: 'Active',
        clearSecret: 'Clear Secret',
        events: 'Events',
        filters: 'Filters (JSON)',
        headers: 'Headers (JSON)',
        retryCount: 'Retry Count',
        secret: 'Secret',
        url: 'URL',
      },
      LEAVE_UNCHANGED,
      itemIndex,
      this.getNode().parameters.updateFields,
    );
    for (const key of ['url', 'events', 'active', 'retryCount'] as const) {
      const value = updateFields[key];
      if (value === undefined) continue;
      if (key === 'url') {
        const url = asText(value, 'URL');
        if (!url) {
          throw new NodeOperationError(this.getNode(), 'URL cannot be empty', { itemIndex });
        }
        body.url = url;
        continue;
      }
      body[key] = key === 'events' ? readEvents(this.getNode(), value, itemIndex) : value;
    }
    // The server reads an empty secret as "stop signing" (`@ValidateIf(o => o.secret
    // !== '')` skips the 16-character floor for exactly that value). A blank field
    // cannot carry that instruction, because an n8n collection yields the empty
    // default as soon as the field is added, so a blank is dropped and the clear is
    // spelled with its own toggle instead.
    if (updateFields.clearSecret === true) {
      body.secret = '';
    } else if (updateFields.secret !== undefined && updateFields.secret !== '') {
      // Validate every non-empty value (including non-strings and whitespace) rather
      // than silently dropping it and returning 200 without rotating the secret.
      assertSecretLength(this.getNode(), updateFields.secret, itemIndex);
      const secret = normalizeWebhookSecret(updateFields.secret);
      if (secret !== undefined) {
        body.secret = secret;
      }
    }
    // Mirror the create-webhook guard so an empty Events selection fails with a clear
    // message here instead of a raw server 400 (the DTO requires at least one event).
    if (Array.isArray(body.events) && body.events.length === 0) {
      throw new NodeOperationError(
        this.getNode(),
        'At least one event must be selected when updating events',
        { itemIndex },
      );
    }
    // Headers are non-nullable server-side (clear them by sending {}); filters are
    // nullable and can only be cleared by sending null (the validator rejects {}).
    for (const key of ['headers', 'filters'] as const) {
      const raw = updateFields[key];
      if (raw === undefined) continue; // field not added — nothing to send
      // A real null, or typed "null" with any padding: ' null' parses to null all the
      // same.
      const isNull = raw === null || (typeof raw === 'string' && raw.trim() === 'null');
      if (key === 'filters' && isNull) {
        body.filters = null; // explicit null clears existing filters
        continue;
      }
      // Headers are NOT NULL server-side and clear with an empty object, so null
      // would be written straight into the column and fail the constraint. Accept
      // the same gesture the sibling field documents and send what the column takes.
      if (key === 'headers' && isNull) {
        body.headers = {};
        continue;
      }
      const parsed = parseJsonObject(
        this.getNode(),
        raw,
        key === 'headers' ? 'Headers' : 'Filters',
        itemIndex,
      );
      if (parsed !== undefined) {
        body[key] = parsed;
      }
    }
    // Every field on this route is optional server-side, so an empty body is a 200
    // that changed nothing. Refuse it here, the way every other update operation in
    // this node does, rather than reporting success for a request that did nothing.
    if (Object.keys(body).length === 0) {
      throw new NodeOperationError(
        this.getNode(),
        'At least one field must be provided to update',
        { itemIndex },
      );
    }
    return {
      endpoint: `/api/sessions/${sessionId}/webhooks/${webhookId}`,
      method: 'PUT',
      body,
    };
  }

  if (operation === 'test') {
    const webhookId = sanitizePathParam(
      this.getNodeParameter('webhookId', itemIndex) as string,
      'Webhook ID',
    );
    return {
      endpoint: `/api/sessions/${sessionId}/webhooks/${webhookId}/test`,
      method: 'POST',
      body: {},
    };
  }

  return null;
}
